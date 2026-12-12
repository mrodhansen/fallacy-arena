use crate::catalog::Rarity;
use crate::engine::{ActiveSpeaker, MatchPhase, SpritePose};

pub const STAGE_W: usize = 640;
pub const STAGE_H: usize = 360;
const PIXEL_COUNT: usize = STAGE_W * STAGE_H;

struct SpriteStrip {
    width: usize,
    height: usize,
    frame_w: usize,
    rgba: Vec<u8>,
}

struct Projectile {
    x: f32,
    y: f32,
    vx: f32,
    vy: f32,
    target_x: f32,
    r: f32,
    g: f32,
    b: f32,
    life: f32,
    max_life: f32,
}

struct Particle {
    x: f32,
    y: f32,
    vx: f32,
    vy: f32,
    r: u8,
    g: u8,
    b: u8,
    size: i32,
    life: f32,
    max_life: f32,
}

struct Shockwave {
    cx: f32,
    cy: f32,
    radius: f32,
    max_radius: f32,
    r: u8,
    g: u8,
    b: u8,
    life: f32,
    max_life: f32,
}

struct DynamicLight {
    x: f32,
    y: f32,
    z: f32,
    radius: f32,
    r: f32,
    g: f32,
    b: f32,
    intensity: f32,
    is_spot: bool,
}

pub struct StageRenderer {
    stage_albedo: Vec<u8>,
    stage_normal: Vec<i16>,
    podium_mask: Vec<u8>,
    output: Vec<u8>,
    shake_scratch: Vec<u8>,
    lights: Vec<DynamicLight>,
    has_stage: bool,
    player_strip: Option<SpriteStrip>,
    opponent_strip: Option<SpriteStrip>,
    time_s: f32,
    left_spot_gain: f32,
    right_spot_gain: f32,
    shake_mag: f32,
    shake_timer: f32,
    hit_flash_right: f32,
    hit_flash_left: f32,
    projectiles: Vec<Projectile>,
    particles: Vec<Particle>,
    shockwaves: Vec<Shockwave>,
    rng_state: u32,
}

impl Default for StageRenderer {
    fn default() -> Self {
        Self::new()
    }
}

impl StageRenderer {
    pub fn new() -> Self {
        let mut stage_normal = vec![0i16; PIXEL_COUNT * 3];
        for i in 0..PIXEL_COUNT {
            stage_normal[i * 3 + 2] = 127;
        }
        Self {
            stage_albedo: vec![20u8; PIXEL_COUNT * 4],
            stage_normal,
            podium_mask: vec![0u8; PIXEL_COUNT],
            output: vec![255u8; PIXEL_COUNT * 4],
            shake_scratch: vec![255u8; PIXEL_COUNT * 4],
            lights: Vec::with_capacity(12),
            has_stage: false,
            player_strip: None,
            opponent_strip: None,
            time_s: 0.0,
            left_spot_gain: 1.0,
            right_spot_gain: 1.0,
            shake_mag: 0.0,
            shake_timer: 0.0,
            hit_flash_right: 0.0,
            hit_flash_left: 0.0,
            projectiles: Vec::new(),
            particles: Vec::new(),
            shockwaves: Vec::new(),
            rng_state: 0x1234_5678,
        }
    }

    fn next_rand(&mut self) -> f32 {
        let mut x = self.rng_state;
        x ^= x << 13;
        x ^= x >> 17;
        x ^= x << 5;
        self.rng_state = x;
        (x as f32) / (u32::MAX as f32)
    }

    pub fn load_stage(&mut self, albedo_rgba: &[u8], normal_rgba: &[u8]) -> Result<(), String> {
        let expected = PIXEL_COUNT * 4;
        if albedo_rgba.len() != expected {
            return Err(format!(
                "Expected stage albedo {} bytes, got {}",
                expected,
                albedo_rgba.len()
            ));
        }
        self.stage_albedo.copy_from_slice(albedo_rgba);

        if normal_rgba.len() == expected {
            for i in 0..PIXEL_COUNT {
                let r = normal_rgba[i * 4] as i16 - 128;
                let g = normal_rgba[i * 4 + 1] as i16 - 128;
                let b = (normal_rgba[i * 4 + 2] as i16 - 128).max(24);
                self.stage_normal[i * 3] = r;
                self.stage_normal[i * 3 + 1] = g;
                self.stage_normal[i * 3 + 2] = b;
            }
        }

        // Foreground podium occlusion mask (left x=84..192, right x=450..558, y=213..332)
        self.podium_mask.fill(0);
        for y in 213..332 {
            for x in 84..192 {
                let idx = (y * STAGE_W + x) * 4;
                let r = self.stage_albedo[idx];
                let b = self.stage_albedo[idx + 2];
                if r > b.saturating_add(16) && r > 42 {
                    self.podium_mask[y * STAGE_W + x] = 1;
                }
            }
            for x in 450..558 {
                let idx = (y * STAGE_W + x) * 4;
                let r = self.stage_albedo[idx];
                let b = self.stage_albedo[idx + 2];
                if r > b.saturating_add(16) && r > 42 {
                    self.podium_mask[y * STAGE_W + x] = 1;
                }
            }
        }

        self.has_stage = true;
        Ok(())
    }

    pub fn load_character_strip(
        &mut self,
        is_player: bool,
        width: usize,
        height: usize,
        rgba: &[u8],
    ) -> Result<(), String> {
        if width < 4 || height == 0 || rgba.len() != width * height * 4 {
            return Err("Invalid character sprite strip dimensions".into());
        }
        let strip = SpriteStrip {
            width,
            height,
            frame_w: width / 4,
            rgba: rgba.to_vec(),
        };
        if is_player {
            self.player_strip = Some(strip);
        } else {
            self.opponent_strip = Some(strip);
        }
        Ok(())
    }

    pub fn spawn_fallacy_burst(&mut self, rarity: Rarity, combo_count: u32) {
        let (r, g, b) = rarity.rgb();
        let count = combo_count.clamp(1, 5);
        for i in 0..count {
            let spread_y = (i as f32 - (count as f32 - 1.0) * 0.5) * 18.0;
            self.projectiles.push(Projectile {
                x: 192.0 - (i as f32) * 14.0,
                y: 170.0 + spread_y,
                vx: 560.0 + (i as f32) * 30.0,
                vy: -spread_y * 0.65,
                target_x: 472.0,
                r: r as f32 / 255.0,
                g: g as f32 / 255.0,
                b: b as f32 / 255.0,
                life: 0.0,
                max_life: 0.55,
            });
        }
        self.shake_mag = match rarity {
            Rarity::Mythic => 7.0,
            Rarity::Arcane => 5.5,
            Rarity::Rare => 4.0,
            _ => if combo_count >= 2 { 4.0 } else { 2.5 },
        };
        self.shake_timer = 0.28;
    }

    pub fn trigger_gavel_slam(&mut self, is_penalty: bool) {
        let (r, g, b) = if is_penalty {
            (255, 62, 92)
        } else {
            (255, 226, 138)
        };
        self.shockwaves.push(Shockwave {
            cx: 320.0,
            cy: 174.0,
            radius: 10.0,
            max_radius: 165.0,
            r,
            g,
            b,
            life: 0.0,
            max_life: 0.34,
        });
        for _ in 0..24 {
            let angle = self.next_rand() * std::f32::consts::TAU;
            let speed = 55.0 + self.next_rand() * 140.0;
            let max_life = 0.45 + self.next_rand() * 0.25;
            self.particles.push(Particle {
                x: 320.0,
                y: 174.0,
                vx: angle.cos() * speed,
                vy: angle.sin() * speed - 20.0,
                r,
                g,
                b,
                size: 2,
                life: 0.0,
                max_life,
            });
        }
        self.shake_mag = if is_penalty { 6.0 } else { 5.0 };
        self.shake_timer = 0.25;
        if is_penalty {
            self.hit_flash_left = 0.35;
        }
    }

    pub fn trigger_knockout_finale(&mut self) {
        for i in 0..5 {
            let fi = i as f32;
            let spread_y = (fi - 2.0) * 16.0;
            let is_gold = i % 2 == 0;
            self.projectiles.push(Projectile {
                x: 192.0 - fi * 18.0,
                y: 168.0 + spread_y,
                vx: 580.0 + fi * 28.0,
                vy: -spread_y * 0.55,
                target_x: 472.0,
                r: 1.0,
                g: if is_gold { 0.80 } else { 0.30 },
                b: if is_gold { 0.22 } else { 0.28 },
                life: 0.0,
                max_life: 0.62,
            });
        }
        self.shockwaves.push(Shockwave {
            cx: 320.0,
            cy: 174.0,
            radius: 12.0,
            max_radius: 185.0,
            r: 255,
            g: 214,
            b: 102,
            life: 0.0,
            max_life: 0.42,
        });
        self.shockwaves.push(Shockwave {
            cx: 472.0,
            cy: 170.0,
            radius: 10.0,
            max_radius: 145.0,
            r: 255,
            g: 112,
            b: 88,
            life: 0.0,
            max_life: 0.48,
        });
        for _ in 0..40 {
            let angle = self.next_rand() * std::f32::consts::TAU;
            let speed = 60.0 + self.next_rand() * 190.0;
            let max_life = 0.55 + self.next_rand() * 0.35;
            let size = if self.next_rand() > 0.45 { 3 } else { 2 };
            let gold = self.next_rand() > 0.35;
            self.particles.push(Particle {
                x: 472.0,
                y: 168.0,
                vx: angle.cos() * speed,
                vy: angle.sin() * speed - 35.0,
                r: 255,
                g: if gold { 214 } else { 96 },
                b: if gold { 92 } else { 78 },
                size,
                life: 0.0,
                max_life,
            });
        }
        self.hit_flash_right = 0.55;
        self.shake_mag = 7.5;
        self.shake_timer = 0.45;
    }

    pub fn update_and_render(
        &mut self,
        dt_ms: u64,
        phase: MatchPhase,
        active_speaker: ActiveSpeaker,
        player_pose: SpritePose,
        opponent_pose: SpritePose,
    ) -> &[u8] {
        let dt = (dt_ms.min(100) as f32) / 1000.0;
        self.time_s += dt;

        let (target_l, target_r) = match (phase, active_speaker) {
            (MatchPhase::Victory, _) => (1.50, 0.42),
            (MatchPhase::Defeat, _) => (0.45, 1.48),
            (_, ActiveSpeaker::Player) => (1.35, 0.76),
            (_, ActiveSpeaker::Opponent) => (0.80, 1.35),
            (_, ActiveSpeaker::Judge) => (0.95, 0.95),
        };
        let lerp = (dt * 6.0).min(1.0);
        self.left_spot_gain += (target_l - self.left_spot_gain) * lerp;
        self.right_spot_gain += (target_r - self.right_spot_gain) * lerp;

        if self.shake_timer > 0.0 {
            self.shake_timer = (self.shake_timer - dt).max(0.0);
        }
        if self.hit_flash_right > 0.0 {
            self.hit_flash_right = (self.hit_flash_right - dt).max(0.0);
        }
        if self.hit_flash_left > 0.0 {
            self.hit_flash_left = (self.hit_flash_left - dt).max(0.0);
        }

        // Advance fallacy energy projectiles & spawn impact bursts
        let mut impacts: Vec<(f32, f32, u8, u8, u8)> = Vec::new();
        let mut trail_sparks: Vec<(f32, f32, u8, u8, u8)> = Vec::new();
        self.projectiles.retain_mut(|p| {
            p.life += dt;
            p.x += p.vx * dt;
            p.y += p.vy * dt + (p.life * 22.0).sin() * 0.8;
            let ur = (p.r * 255.0) as u8;
            let ug = (p.g * 255.0) as u8;
            let ub = (p.b * 255.0) as u8;
            trail_sparks.push((p.x, p.y, ur, ug, ub));
            if p.x >= p.target_x || p.life >= p.max_life {
                impacts.push((p.x.min(p.target_x), p.y, ur, ug, ub));
                false
            } else {
                true
            }
        });

        for (tx, ty, r, g, b) in trail_sparks {
            let rx = (self.next_rand() - 0.5) * 28.0;
            let ry = (self.next_rand() - 0.5) * 28.0;
            self.particles.push(Particle {
                x: tx,
                y: ty,
                vx: -40.0 + rx,
                vy: ry,
                r,
                g,
                b,
                size: 2,
                life: 0.0,
                max_life: 0.22,
            });
        }

        for (ix, iy, r, g, b) in impacts {
            self.hit_flash_right = 0.28;
            self.shockwaves.push(Shockwave {
                cx: ix,
                cy: iy,
                radius: 6.0,
                max_radius: 74.0,
                r,
                g,
                b,
                life: 0.0,
                max_life: 0.28,
            });
            for _ in 0..22 {
                let angle = self.next_rand() * std::f32::consts::TAU;
                let spd = 45.0 + self.next_rand() * 165.0;
                let size = if self.next_rand() > 0.5 { 3 } else { 2 };
                let max_life = 0.35 + self.next_rand() * 0.25;
                self.particles.push(Particle {
                    x: ix,
                    y: iy,
                    vx: angle.cos() * spd,
                    vy: angle.sin() * spd,
                    r,
                    g,
                    b,
                    size,
                    life: 0.0,
                    max_life,
                });
            }
        }

        self.particles.retain_mut(|pt| {
            pt.life += dt;
            pt.x += pt.vx * dt;
            pt.y += pt.vy * dt;
            pt.vy += 120.0 * dt;
            pt.life < pt.max_life
        });
        self.shockwaves.retain_mut(|sw| {
            sw.life += dt;
            let t = (sw.life / sw.max_life).min(1.0);
            sw.radius = 6.0 + (sw.max_radius - 6.0) * (1.0 - (1.0 - t) * (1.0 - t));
            sw.life < sw.max_life
        });

        // Build dynamic 2D normal-mapped light list without re-allocating
        let sway = (self.time_s * 1.4).sin() * 14.0;
        self.lights.clear();
        self.lights.push(DynamicLight {
            x: 138.0 + sway,
            y: 120.0,
            z: 95.0,
            radius: 230.0,
            r: 1.0,
            g: 0.84,
            b: 0.56,
            intensity: 0.58 * self.left_spot_gain,
            is_spot: true,
        });
        self.lights.push(DynamicLight {
            x: 502.0 - sway,
            y: 120.0,
            z: 95.0,
            radius: 230.0,
            r: 1.0,
            g: 0.84,
            b: 0.56,
            intensity: 0.58 * self.right_spot_gain,
            is_spot: true,
        });
        let judge_pulse = if phase == MatchPhase::Judging {
            0.72 + (self.time_s * 7.0).sin() * 0.22
        } else {
            0.26 + (self.time_s * 2.2).sin() * 0.05
        };
        self.lights.push(DynamicLight {
            x: 320.0,
            y: 162.0,
            z: 70.0,
            radius: 145.0,
            r: 1.0,
            g: 0.82,
            b: 0.34,
            intensity: judge_pulse,
            is_spot: false,
        });
        for p in &self.projectiles {
            self.lights.push(DynamicLight {
                x: p.x,
                y: p.y,
                z: 48.0,
                radius: 145.0,
                r: p.r,
                g: p.g,
                b: p.b,
                intensity: 1.45,
                is_spot: false,
            });
        }

        // Pass 1: Real-time 2D normal-map lit stage into output buffer (zero clones)
        if self.has_stage {
            render_lit_stage(
                &self.stage_albedo,
                &self.stage_normal,
                &self.lights,
                &mut self.output,
            );
        } else {
            for i in 0..PIXEL_COUNT {
                let o = i * 4;
                self.output[o] = 18;
                self.output[o + 1] = 16;
                self.output[o + 2] = 36;
                self.output[o + 3] = 255;
            }
        }

        // Pass 2: Composite Player (left) & Opponent (right) with courtroom dynamic lighting & podium contact shadows (ZERO clones!)
        let idle_bob_l = if player_pose == SpritePose::Idle {
            ((self.time_s * 3.4).sin() * 1.6).round() as i32
        } else if player_pose == SpritePose::Argue {
            -2
        } else {
            0
        };
        let idle_bob_r = if opponent_pose == SpritePose::Idle {
            ((self.time_s * 3.1 + 1.2).sin() * 1.6).round() as i32
        } else if opponent_pose == SpritePose::Argue {
            -2
        } else {
            0
        };
        let lunge_l = if player_pose == SpritePose::Argue { 8 } else { 0 };
        let lunge_r = if opponent_pose == SpritePose::Argue { -8 } else { 0 };

        if let Some(strip) = self.player_strip.as_ref() {
            blit_sprite_frame_lit(
                strip,
                player_pose as usize,
                54 + lunge_l,
                96 + idle_bob_l,
                2,
                &self.lights,
                &self.podium_mask,
                self.hit_flash_left > 0.0,
                &mut self.output,
            );
        }

        if let Some(strip) = self.opponent_strip.as_ref() {
            blit_sprite_frame_lit(
                strip,
                opponent_pose as usize,
                396 + lunge_r,
                96 + idle_bob_r,
                2,
                &self.lights,
                &self.podium_mask,
                self.hit_flash_right > 0.0,
                &mut self.output,
            );
        }

        // Pass 3: Dust motes, fallacy orbs, shockwaves, particles (ZERO clones!)
        render_dust_motes(self.time_s, &mut self.output);
        for p in &self.projectiles {
            draw_glow_orb(
                &mut self.output,
                p.x as i32,
                p.y as i32,
                9,
                (p.r * 255.0) as u8,
                (p.g * 255.0) as u8,
                (p.b * 255.0) as u8,
            );
        }
        for sw in &self.shockwaves {
            let fade = 1.0 - (sw.life / sw.max_life).min(1.0);
            draw_ring(
                &mut self.output,
                sw.cx as i32,
                sw.cy as i32,
                sw.radius as i32,
                sw.r,
                sw.g,
                sw.b,
                fade,
            );
        }
        for pt in &self.particles {
            let fade = 1.0 - (pt.life / pt.max_life).min(1.0);
            draw_rect_additive(
                &mut self.output,
                pt.x as i32,
                pt.y as i32,
                pt.size,
                pt.size,
                pt.r,
                pt.g,
                pt.b,
                fade,
            );
        }

        // Pass 4: Integer-pixel screen shake using pre-allocated scratch buffer (ZERO heap allocations!)
        if self.shake_timer > 0.0 {
            let strength = self.shake_mag * (self.shake_timer / 0.28).min(1.0);
            let ox = ((self.time_s * 68.0).sin() * strength).round() as i32;
            let oy = ((self.time_s * 83.0).cos() * strength * 0.7).round() as i32;
            if ox != 0 || oy != 0 {
                apply_screen_shake(&mut self.output, &mut self.shake_scratch, ox, oy);
            }
        }

        &self.output
    }
}

fn render_lit_stage(
    stage_albedo: &[u8],
    stage_normal: &[i16],
    lights: &[DynamicLight],
    output: &mut [u8],
) {
    for i in 0..PIXEL_COUNT {
        let o = i * 4;
        output[o] = ((stage_albedo[o] as f32) * 0.68).min(255.0) as u8;
        output[o + 1] = ((stage_albedo[o + 1] as f32) * 0.67).min(255.0) as u8;
        output[o + 2] = ((stage_albedo[o + 2] as f32) * 0.74).min(255.0) as u8;
        output[o + 3] = 255;
    }

    for light in lights {
        let rad = light.radius;
        let rad_sq = rad * rad;
        let inv_rad_sq = 1.0 / rad_sq;
        let x0 = ((light.x - rad).floor() as i32).max(0) as usize;
        let x1 = ((light.x + rad).ceil() as i32).min(STAGE_W as i32) as usize;
        let y0 = ((light.y - rad).floor() as i32).max(0) as usize;
        let y1 = ((light.y + rad).ceil() as i32).min(STAGE_H as i32) as usize;
        let spot_scale = if light.is_spot { 0.85 } else { 1.05 };

        for y in y0..y1 {
            let dy = light.y - (y as f32);
            let dy_sq = dy * dy;
            let row_off = y * STAGE_W;
            for x in x0..x1 {
                let dx = light.x - (x as f32);
                let dist_sq = dx * dx + dy_sq;
                if dist_sq >= rad_sq {
                    continue;
                }
                let falloff = 1.0 - dist_sq * inv_rad_sq;
                let atten = falloff * falloff * light.intensity;

                let idx = row_off + x;
                let n_off = idx * 3;
                let nx = stage_normal[n_off] as f32;
                let ny = stage_normal[n_off + 1] as f32;
                let nz = stage_normal[n_off + 2] as f32;

                let inv_len = 1.0 / (dist_sq + light.z * light.z).sqrt();
                let ndotl = ((nx * dx + ny * (-dy) + nz * light.z) * inv_len / 127.0)
                    .clamp(0.18, 1.0);
                let boost = atten * ndotl * spot_scale;

                let o = idx * 4;
                let ar = stage_albedo[o] as f32;
                let ag = stage_albedo[o + 1] as f32;
                let ab = stage_albedo[o + 2] as f32;

                output[o] = (output[o] as f32 + ar * light.r * boost).min(255.0) as u8;
                output[o + 1] = (output[o + 1] as f32 + ag * light.g * boost).min(255.0) as u8;
                output[o + 2] = (output[o + 2] as f32 + ab * light.b * boost).min(255.0) as u8;
            }
        }
    }
}

#[allow(clippy::too_many_arguments)]
fn blit_sprite_frame_lit(
    strip: &SpriteStrip,
    frame_idx: usize,
    dst_x: i32,
    dst_y: i32,
    scale: usize,
    lights: &[DynamicLight],
    podium_mask: &[u8],
    white_flash: bool,
    output: &mut [u8],
) {
    let fx0 = (frame_idx % 4) * strip.frame_w;

    for sy in 0..strip.height {
        // Subtle vertical ambient gradient + contact shadow right above podium top (y ~ 202..216)
        let world_y = (dst_y + (sy * scale) as i32) as f32;
        let contact_shadow = if world_y > 196.0 && world_y < 224.0 {
            let t = ((world_y - 196.0) / 28.0).clamp(0.0, 1.0);
            1.0 - t * 0.24
        } else {
            1.0
        };

        for sx in 0..strip.frame_w {
            let s_idx = (sy * strip.width + fx0 + sx) * 4;
            let a = strip.rgba[s_idx + 3];
            if a < 128 {
                continue;
            }

            let base_dx = dst_x + (sx * scale) as i32;
            let base_dy = dst_y + (sy * scale) as i32;

            let (sr, sg, sb) = if white_flash {
                // Blend bright warm flash while preserving pixel outline contrast
                let r = ((strip.rgba[s_idx] as f32) * 0.35 + 166.0).min(255.0) as u8;
                let g = ((strip.rgba[s_idx + 1] as f32) * 0.35 + 158.0).min(255.0) as u8;
                let b = ((strip.rgba[s_idx + 2] as f32) * 0.35 + 132.0).min(255.0) as u8;
                (r, g, b)
            } else {
                // Sample courtroom dynamic lights (spotlights + colored fallacy orbs!) onto character pixels
                let wx = base_dx as f32 + 0.5;
                let wy = base_dy as f32 + 0.5;
                let mut lr = 0.58_f32;
                let mut lg = 0.57_f32;
                let mut lb = 0.64_f32;
                for light in lights {
                    let dx = light.x - wx;
                    let dy = light.y - wy;
                    let dist_sq = dx * dx + dy * dy;
                    let rad_sq = light.radius * light.radius;
                    if dist_sq >= rad_sq {
                        continue;
                    }
                    let falloff = 1.0 - dist_sq / rad_sq;
                    let atten = falloff * falloff * light.intensity * if light.is_spot { 0.72 } else { 0.95 };
                    lr += light.r * atten;
                    lg += light.g * atten;
                    lb += light.b * atten;
                }
                lr = (lr * contact_shadow).min(1.22);
                lg = (lg * contact_shadow).min(1.20);
                lb = (lb * contact_shadow).min(1.22);
                (
                    ((strip.rgba[s_idx] as f32) * lr).min(255.0) as u8,
                    ((strip.rgba[s_idx + 1] as f32) * lg).min(255.0) as u8,
                    ((strip.rgba[s_idx + 2] as f32) * lb).min(255.0) as u8,
                )
            };

            for dy in 0..scale as i32 {
                let py = base_dy + dy;
                if py < 0 || py >= STAGE_H as i32 {
                    continue;
                }
                for dx in 0..scale as i32 {
                    let px = base_dx + dx;
                    if px < 0 || px >= STAGE_W as i32 {
                        continue;
                    }
                    let pidx = (py as usize) * STAGE_W + (px as usize);
                    if podium_mask[pidx] != 0 {
                        continue;
                    }
                    let o = pidx * 4;
                    output[o] = sr;
                    output[o + 1] = sg;
                    output[o + 2] = sb;
                    output[o + 3] = 255;
                }
            }
        }
    }
}

fn render_dust_motes(time_s: f32, output: &mut [u8]) {
    for i in 0..16 {
        let fi = i as f32;
        let side = if i % 2 == 0 { 136.0 } else { 502.0 };
        let x = (side + ((time_s * 0.7 + fi * 1.7).sin() * 44.0)) as i32;
        let y = ((fi * 29.0 + time_s * 14.0) % 210.0) as i32 + 12;
        let alpha = 0.25 + 0.25 * (time_s * 2.5 + fi).sin().abs();
        draw_rect_additive(output, x, y, 2, 2, 255, 232, 165, alpha);
    }
}

fn draw_glow_orb(output: &mut [u8], cx: i32, cy: i32, radius: i32, r: u8, g: u8, b: u8) {
    let r2 = radius * radius;
    for dy in -radius..=radius {
        let py = cy + dy;
        if py < 0 || py >= STAGE_H as i32 {
            continue;
        }
        for dx in -radius..=radius {
            let px = cx + dx;
            if px < 0 || px >= STAGE_W as i32 {
                continue;
            }
            let d2 = dx * dx + dy * dy;
            if d2 > r2 {
                continue;
            }
            let t = 1.0 - (d2 as f32 / r2 as f32);
            let o = ((py as usize) * STAGE_W + (px as usize)) * 4;
            if d2 <= (r2 / 5) {
                output[o] = 255;
                output[o + 1] = 255;
                output[o + 2] = 255;
            } else {
                output[o] = (output[o] as f32 + (r as f32) * t).min(255.0) as u8;
                output[o + 1] = (output[o + 1] as f32 + (g as f32) * t).min(255.0) as u8;
                output[o + 2] = (output[o + 2] as f32 + (b as f32) * t).min(255.0) as u8;
            }
        }
    }
}

#[allow(clippy::too_many_arguments)]
fn draw_ring(output: &mut [u8], cx: i32, cy: i32, radius: i32, r: u8, g: u8, b: u8, alpha: f32) {
    let steps = (radius * 6).max(24);
    for i in 0..steps {
        let ang = (i as f32 / steps as f32) * std::f32::consts::TAU;
        let px = cx + (ang.cos() * radius as f32).round() as i32;
        let py = cy + (ang.sin() * radius as f32).round() as i32;
        draw_rect_additive(output, px, py, 2, 2, r, g, b, alpha);
    }
}

#[allow(clippy::too_many_arguments)]
fn draw_rect_additive(
    output: &mut [u8],
    x0: i32,
    y0: i32,
    w: i32,
    h: i32,
    r: u8,
    g: u8,
    b: u8,
    alpha: f32,
) {
    let a = alpha.clamp(0.0, 1.0);
    for dy in 0..h {
        let py = y0 + dy;
        if py < 0 || py >= STAGE_H as i32 {
            continue;
        }
        for dx in 0..w {
            let px = x0 + dx;
            if px < 0 || px >= STAGE_W as i32 {
                continue;
            }
            let o = ((py as usize) * STAGE_W + (px as usize)) * 4;
            output[o] = (output[o] as f32 + (r as f32) * a).min(255.0) as u8;
            output[o + 1] = (output[o + 1] as f32 + (g as f32) * a).min(255.0) as u8;
            output[o + 2] = (output[o + 2] as f32 + (b as f32) * a).min(255.0) as u8;
        }
    }
}

fn apply_screen_shake(output: &mut [u8], scratch: &mut [u8], ox: i32, oy: i32) {
    scratch.copy_from_slice(output);
    for y in 0..STAGE_H as i32 {
        let sy = (y - oy).clamp(0, STAGE_H as i32 - 1) as usize;
        for x in 0..STAGE_W as i32 {
            let sx = (x - ox).clamp(0, STAGE_W as i32 - 1) as usize;
            let dst = ((y as usize) * STAGE_W + (x as usize)) * 4;
            let src = (sy * STAGE_W + sx) * 4;
            output[dst..dst + 4].copy_from_slice(&scratch[src..src + 4]);
        }
    }
}
