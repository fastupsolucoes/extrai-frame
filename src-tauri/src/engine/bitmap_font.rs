use image::{Rgb, RgbImage};

/// Clean 5x7 monochrome bitmap font for deterministic, zero-dependency text rendering
/// on mosaic contact sheets (supports printable ASCII + Portuguese Latin-1 diacritics).
pub const GLYPH_WIDTH: u32 = 5;
pub const GLYPH_HEIGHT: u32 = 7;
pub const GLYPH_ADVANCE: u32 = 6;

#[derive(Clone, Copy)]
enum Diacritic {
    None,
    Acute,
    Grave,
    Circumflex,
    Tilde,
    Diaeresis,
    Cedilla,
}

fn decompose_char(ch: char) -> (char, Diacritic) {
    match ch {
        'á' => ('a', Diacritic::Acute),
        'à' => ('a', Diacritic::Grave),
        'â' => ('a', Diacritic::Circumflex),
        'ã' => ('a', Diacritic::Tilde),
        'ä' => ('a', Diacritic::Diaeresis),
        'Á' => ('A', Diacritic::Acute),
        'À' => ('A', Diacritic::Grave),
        'Â' => ('A', Diacritic::Circumflex),
        'Ã' => ('A', Diacritic::Tilde),
        'Ä' => ('A', Diacritic::Diaeresis),
        'é' => ('e', Diacritic::Acute),
        'è' => ('e', Diacritic::Grave),
        'ê' => ('e', Diacritic::Circumflex),
        'ë' => ('e', Diacritic::Diaeresis),
        'É' => ('E', Diacritic::Acute),
        'È' => ('E', Diacritic::Grave),
        'Ê' => ('E', Diacritic::Circumflex),
        'í' => ('i', Diacritic::Acute),
        'ì' => ('i', Diacritic::Grave),
        'î' => ('i', Diacritic::Circumflex),
        'Í' => ('I', Diacritic::Acute),
        'ó' => ('o', Diacritic::Acute),
        'ò' => ('o', Diacritic::Grave),
        'ô' => ('o', Diacritic::Circumflex),
        'õ' => ('o', Diacritic::Tilde),
        'ö' => ('o', Diacritic::Diaeresis),
        'Ó' => ('O', Diacritic::Acute),
        'Ô' => ('O', Diacritic::Circumflex),
        'Õ' => ('O', Diacritic::Tilde),
        'ú' => ('u', Diacritic::Acute),
        'ù' => ('u', Diacritic::Grave),
        'û' => ('u', Diacritic::Circumflex),
        'ü' => ('u', Diacritic::Diaeresis),
        'Ú' => ('U', Diacritic::Acute),
        'ç' => ('c', Diacritic::Cedilla),
        'Ç' => ('C', Diacritic::Cedilla),
        'ñ' => ('n', Diacritic::Tilde),
        'Ñ' => ('N', Diacritic::Tilde),
        '—' | '–' => ('-', Diacritic::None),
        '×' => ('x', Diacritic::None),
        '•' => ('*', Diacritic::None),
        '“' | '”' => ('"', Diacritic::None),
        '‘' | '’' => ('\'', Diacritic::None),
        other => (other, Diacritic::None),
    }
}

/// 5x7 glyph rows (top to bottom), bits 4..=0 left to right.
fn ascii_glyph(ch: char) -> [u8; 7] {
    match ch {
        ' ' => [0, 0, 0, 0, 0, 0, 0],
        '!' => [0x04, 0x04, 0x04, 0x04, 0x04, 0x00, 0x04],
        '"' => [0x0A, 0x0A, 0x00, 0x00, 0x00, 0x00, 0x00],
        '#' => [0x0A, 0x1F, 0x0A, 0x0A, 0x1F, 0x0A, 0x00],
        '$' => [0x04, 0x0F, 0x14, 0x0E, 0x05, 0x1E, 0x04],
        '%' => [0x19, 0x1A, 0x04, 0x04, 0x0B, 0x13, 0x00],
        '&' => [0x0C, 0x12, 0x14, 0x08, 0x15, 0x12, 0x0D],
        '\'' => [0x04, 0x04, 0x00, 0x00, 0x00, 0x00, 0x00],
        '(' => [0x02, 0x04, 0x08, 0x08, 0x08, 0x04, 0x02],
        ')' => [0x08, 0x04, 0x02, 0x02, 0x02, 0x04, 0x08],
        '*' => [0x00, 0x04, 0x0E, 0x04, 0x00, 0x00, 0x00],
        '+' => [0x00, 0x04, 0x04, 0x1F, 0x04, 0x04, 0x00],
        ',' => [0x00, 0x00, 0x00, 0x00, 0x04, 0x04, 0x08],
        '-' => [0x00, 0x00, 0x00, 0x1F, 0x00, 0x00, 0x00],
        '.' => [0x00, 0x00, 0x00, 0x00, 0x00, 0x06, 0x06],
        '/' => [0x01, 0x02, 0x02, 0x04, 0x08, 0x08, 0x10],
        '0' => [0x0E, 0x11, 0x13, 0x15, 0x19, 0x11, 0x0E],
        '1' => [0x04, 0x0C, 0x04, 0x04, 0x04, 0x04, 0x0E],
        '2' => [0x0E, 0x11, 0x01, 0x06, 0x08, 0x10, 0x1F],
        '3' => [0x1E, 0x01, 0x01, 0x0E, 0x01, 0x01, 0x1E],
        '4' => [0x02, 0x06, 0x0A, 0x12, 0x1F, 0x02, 0x02],
        '5' => [0x1F, 0x10, 0x1E, 0x01, 0x01, 0x11, 0x0E],
        '6' => [0x06, 0x08, 0x10, 0x1E, 0x11, 0x11, 0x0E],
        '7' => [0x1F, 0x01, 0x02, 0x04, 0x08, 0x08, 0x08],
        '8' => [0x0E, 0x11, 0x11, 0x0E, 0x11, 0x11, 0x0E],
        '9' => [0x0E, 0x11, 0x11, 0x0F, 0x01, 0x02, 0x0C],
        ':' => [0x00, 0x06, 0x06, 0x00, 0x06, 0x06, 0x00],
        ';' => [0x00, 0x04, 0x04, 0x00, 0x04, 0x04, 0x08],
        '<' => [0x02, 0x04, 0x08, 0x10, 0x08, 0x04, 0x02],
        '=' => [0x00, 0x00, 0x1F, 0x00, 0x1F, 0x00, 0x00],
        '>' => [0x08, 0x04, 0x02, 0x01, 0x02, 0x04, 0x08],
        '?' => [0x0E, 0x11, 0x01, 0x06, 0x04, 0x00, 0x04],
        '@' => [0x0E, 0x11, 0x17, 0x15, 0x17, 0x10, 0x0E],
        'A' => [0x0E, 0x11, 0x11, 0x1F, 0x11, 0x11, 0x11],
        'B' => [0x1E, 0x11, 0x11, 0x1E, 0x11, 0x11, 0x1E],
        'C' => [0x0E, 0x11, 0x10, 0x10, 0x10, 0x11, 0x0E],
        'D' => [0x1E, 0x11, 0x11, 0x11, 0x11, 0x11, 0x1E],
        'E' => [0x1F, 0x10, 0x10, 0x1E, 0x10, 0x10, 0x1F],
        'F' => [0x1F, 0x10, 0x10, 0x1E, 0x10, 0x10, 0x10],
        'G' => [0x0E, 0x11, 0x10, 0x17, 0x11, 0x11, 0x0F],
        'H' => [0x11, 0x11, 0x11, 0x1F, 0x11, 0x11, 0x11],
        'I' => [0x0E, 0x04, 0x04, 0x04, 0x04, 0x04, 0x0E],
        'J' => [0x07, 0x02, 0x02, 0x02, 0x12, 0x12, 0x0C],
        'K' => [0x11, 0x12, 0x14, 0x18, 0x14, 0x12, 0x11],
        'L' => [0x10, 0x10, 0x10, 0x10, 0x10, 0x10, 0x1F],
        'M' => [0x11, 0x1B, 0x15, 0x15, 0x11, 0x11, 0x11],
        'N' => [0x11, 0x19, 0x15, 0x13, 0x11, 0x11, 0x11],
        'O' => [0x0E, 0x11, 0x11, 0x11, 0x11, 0x11, 0x0E],
        'P' => [0x1E, 0x11, 0x11, 0x1E, 0x10, 0x10, 0x10],
        'Q' => [0x0E, 0x11, 0x11, 0x11, 0x15, 0x12, 0x0D],
        'R' => [0x1E, 0x11, 0x11, 0x1E, 0x14, 0x12, 0x11],
        'S' => [0x0F, 0x10, 0x10, 0x0E, 0x01, 0x01, 0x1E],
        'T' => [0x1F, 0x04, 0x04, 0x04, 0x04, 0x04, 0x04],
        'U' => [0x11, 0x11, 0x11, 0x11, 0x11, 0x11, 0x0E],
        'V' => [0x11, 0x11, 0x11, 0x11, 0x11, 0x0A, 0x04],
        'W' => [0x11, 0x11, 0x11, 0x15, 0x15, 0x1B, 0x11],
        'X' => [0x11, 0x11, 0x0A, 0x04, 0x0A, 0x11, 0x11],
        'Y' => [0x11, 0x11, 0x0A, 0x04, 0x04, 0x04, 0x04],
        'Z' => [0x1F, 0x01, 0x02, 0x04, 0x08, 0x10, 0x1F],
        '[' => [0x0E, 0x08, 0x08, 0x08, 0x08, 0x08, 0x0E],
        '\\' => [0x10, 0x08, 0x08, 0x04, 0x02, 0x02, 0x01],
        ']' => [0x0E, 0x02, 0x02, 0x02, 0x02, 0x02, 0x0E],
        '^' => [0x04, 0x0A, 0x11, 0x00, 0x00, 0x00, 0x00],
        '_' => [0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x1F],
        '`' => [0x08, 0x04, 0x00, 0x00, 0x00, 0x00, 0x00],
        'a' => [0x00, 0x00, 0x0E, 0x01, 0x0F, 0x11, 0x0F],
        'b' => [0x10, 0x10, 0x1E, 0x11, 0x11, 0x11, 0x1E],
        'c' => [0x00, 0x00, 0x0E, 0x10, 0x10, 0x11, 0x0E],
        'd' => [0x01, 0x01, 0x0F, 0x11, 0x11, 0x11, 0x0F],
        'e' => [0x00, 0x00, 0x0E, 0x11, 0x1F, 0x10, 0x0E],
        'f' => [0x06, 0x08, 0x1E, 0x08, 0x08, 0x08, 0x08],
        'g' => [0x00, 0x00, 0x0F, 0x11, 0x0F, 0x01, 0x0E],
        'h' => [0x10, 0x10, 0x1E, 0x11, 0x11, 0x11, 0x11],
        'i' => [0x04, 0x00, 0x0C, 0x04, 0x04, 0x04, 0x0E],
        'j' => [0x02, 0x00, 0x06, 0x02, 0x02, 0x12, 0x0C],
        'k' => [0x10, 0x10, 0x12, 0x14, 0x18, 0x14, 0x12],
        'l' => [0x0C, 0x04, 0x04, 0x04, 0x04, 0x04, 0x0E],
        'm' => [0x00, 0x00, 0x1A, 0x15, 0x15, 0x15, 0x11],
        'n' => [0x00, 0x00, 0x1E, 0x11, 0x11, 0x11, 0x11],
        'o' => [0x00, 0x00, 0x0E, 0x11, 0x11, 0x11, 0x0E],
        'p' => [0x00, 0x00, 0x1E, 0x11, 0x1E, 0x10, 0x10],
        'q' => [0x00, 0x00, 0x0F, 0x11, 0x0F, 0x01, 0x01],
        'r' => [0x00, 0x00, 0x16, 0x19, 0x10, 0x10, 0x10],
        's' => [0x00, 0x00, 0x0F, 0x10, 0x0E, 0x01, 0x1E],
        't' => [0x08, 0x08, 0x1E, 0x08, 0x08, 0x09, 0x06],
        'u' => [0x00, 0x00, 0x11, 0x11, 0x11, 0x13, 0x0D],
        'v' => [0x00, 0x00, 0x11, 0x11, 0x11, 0x0A, 0x04],
        'w' => [0x00, 0x00, 0x11, 0x11, 0x15, 0x15, 0x0A],
        'x' => [0x00, 0x00, 0x11, 0x0A, 0x04, 0x0A, 0x11],
        'y' => [0x00, 0x00, 0x11, 0x11, 0x0F, 0x01, 0x0E],
        'z' => [0x00, 0x00, 0x1F, 0x02, 0x04, 0x08, 0x1F],
        '{' => [0x02, 0x04, 0x04, 0x08, 0x04, 0x04, 0x02],
        '|' => [0x04, 0x04, 0x04, 0x04, 0x04, 0x04, 0x04],
        '}' => [0x08, 0x04, 0x04, 0x02, 0x04, 0x04, 0x08],
        '~' => [0x00, 0x00, 0x08, 0x15, 0x02, 0x00, 0x00],
        _ => [0x0E, 0x11, 0x01, 0x06, 0x04, 0x00, 0x04],
    }
}

fn draw_pixel_block(img: &mut RgbImage, x: i32, y: i32, scale: u32, color: Rgb<u8>) {
    let w = img.width() as i32;
    let h = img.height() as i32;
    let s = scale as i32;
    for dy in 0..s {
        let py = y + dy;
        if py < 0 || py >= h {
            continue;
        }
        for dx in 0..s {
            let px = x + dx;
            if px >= 0 && px < w {
                img.put_pixel(px as u32, py as u32, color);
            }
        }
    }
}

pub fn draw_text(
    img: &mut RgbImage,
    start_x: u32,
    start_y: u32,
    text: &str,
    scale: u32,
    color: Rgb<u8>,
    max_width_px: u32,
) {
    let scale = scale.max(1);
    let char_advance = GLYPH_ADVANCE * scale;
    let max_chars = (max_width_px / char_advance) as usize;
    if max_chars == 0 {
        return;
    }

    let chars: Vec<char> = text.chars().collect();
    let display_chars: Vec<char> = if chars.len() > max_chars && max_chars >= 4 {
        let mut v = chars[..(max_chars - 3)].to_vec();
        v.extend(['.', '.', '.']);
        v
    } else if chars.len() > max_chars {
        chars[..max_chars].to_vec()
    } else {
        chars
    };

    for (idx, ch) in display_chars.into_iter().enumerate() {
        let (base, diacritic) = decompose_char(ch);
        let glyph = ascii_glyph(base);
        let gx = (start_x + (idx as u32) * char_advance) as i32;
        let gy = start_y as i32;

        for (row_idx, row_bits) in glyph.iter().enumerate() {
            for col_idx in 0..GLYPH_WIDTH {
                let mask = 1 << (GLYPH_WIDTH - 1 - col_idx);
                if (row_bits & mask) != 0 {
                    draw_pixel_block(
                        img,
                        gx + (col_idx * scale) as i32,
                        gy + (row_idx as u32 * scale) as i32,
                        scale,
                        color,
                    );
                }
            }
        }

        // Draw crisp diacritic mark above or below glyph
        let is_upper = base.is_ascii_uppercase();
        let accent_y = if is_upper {
            gy - (2 * scale) as i32
        } else {
            gy
        };
        match diacritic {
            Diacritic::None => {}
            Diacritic::Acute => {
                draw_pixel_block(img, gx + (3 * scale) as i32, accent_y, scale, color);
                draw_pixel_block(
                    img,
                    gx + (2 * scale) as i32,
                    accent_y + scale as i32,
                    scale,
                    color,
                );
            }
            Diacritic::Grave => {
                draw_pixel_block(img, gx + scale as i32, accent_y, scale, color);
                draw_pixel_block(
                    img,
                    gx + (2 * scale) as i32,
                    accent_y + scale as i32,
                    scale,
                    color,
                );
            }
            Diacritic::Circumflex => {
                draw_pixel_block(img, gx + (2 * scale) as i32, accent_y, scale, color);
                draw_pixel_block(
                    img,
                    gx + scale as i32,
                    accent_y + scale as i32,
                    scale,
                    color,
                );
                draw_pixel_block(
                    img,
                    gx + (3 * scale) as i32,
                    accent_y + scale as i32,
                    scale,
                    color,
                );
            }
            Diacritic::Tilde => {
                draw_pixel_block(
                    img,
                    gx + scale as i32,
                    accent_y + scale as i32,
                    scale,
                    color,
                );
                draw_pixel_block(img, gx + (2 * scale) as i32, accent_y, scale, color);
                draw_pixel_block(
                    img,
                    gx + (3 * scale) as i32,
                    accent_y + scale as i32,
                    scale,
                    color,
                );
            }
            Diacritic::Diaeresis => {
                draw_pixel_block(img, gx + scale as i32, accent_y, scale, color);
                draw_pixel_block(img, gx + (3 * scale) as i32, accent_y, scale, color);
            }
            Diacritic::Cedilla => {
                draw_pixel_block(
                    img,
                    gx + (2 * scale) as i32,
                    gy + (GLYPH_HEIGHT * scale) as i32,
                    scale,
                    color,
                );
                draw_pixel_block(
                    img,
                    gx + scale as i32,
                    gy + ((GLYPH_HEIGHT + 1) * scale) as i32,
                    scale,
                    color,
                );
            }
        }
    }
}

pub fn fill_rect(img: &mut RgbImage, x: u32, y: u32, w: u32, h: u32, color: Rgb<u8>) {
    let x_end = (x + w).min(img.width());
    let y_end = (y + h).min(img.height());
    for py in y..y_end {
        for px in x..x_end {
            img.put_pixel(px, py, color);
        }
    }
}

pub fn draw_rect_border(img: &mut RgbImage, x: u32, y: u32, w: u32, h: u32, color: Rgb<u8>) {
    if w == 0 || h == 0 {
        return;
    }
    fill_rect(img, x, y, w, 1, color);
    fill_rect(img, x, y + h.saturating_sub(1), w, 1, color);
    fill_rect(img, x, y, 1, h, color);
    fill_rect(img, x + w.saturating_sub(1), y, 1, h, color);
}

pub fn parse_hex_color(hex: &str) -> Rgb<u8> {
    let cleaned = hex.trim().trim_start_matches('#');
    if cleaned.len() == 6 {
        if let (Ok(r), Ok(g), Ok(b)) = (
            u8::from_str_radix(&cleaned[0..2], 16),
            u8::from_str_radix(&cleaned[2..4], 16),
            u8::from_str_radix(&cleaned[4..6], 16),
        ) {
            return Rgb([r, g, b]);
        }
    }
    Rgb([18, 18, 18])
}

pub fn is_dark_color(color: Rgb<u8>) -> bool {
    let luma =
        0.299 * f64::from(color[0]) + 0.587 * f64::from(color[1]) + 0.114 * f64::from(color[2]);
    luma < 140.0
}
