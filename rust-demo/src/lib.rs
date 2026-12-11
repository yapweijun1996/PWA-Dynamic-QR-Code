use qrcodegen::{QrCode, QrCodeEcc, QrSegment};
use std::cell::{Cell, RefCell};

const MAX_TEXT: usize = 600;
const MAX_DIMENSION: usize = 640;
const MAX_IMAGE: usize = MAX_DIMENSION * MAX_DIMENSION;
const MAX_FIVE_POINT_RETRIES: usize = 4;

thread_local! {
    static INPUT: RefCell<Vec<u8>> = const { RefCell::new(Vec::new()) };
    static OUTPUT: RefCell<Vec<u8>> = const { RefCell::new(Vec::new()) };
    static SEGMENTS: RefCell<Vec<u8>> = const { RefCell::new(Vec::new()) };
    static REPORTED_ECI: Cell<i32> = const { Cell::new(0) };
}

#[no_mangle]
pub extern "C" fn contract_version() -> u32 { 6 }

// The worker supplies exactly the requested number of bytes before invoking an operation.
#[no_mangle]
pub extern "C" fn input_buffer(len: usize) -> *mut u8 {
    if len == 0 || len > MAX_IMAGE { return std::ptr::null_mut(); }
    INPUT.with(|buffer| {
        let mut buffer = buffer.borrow_mut();
        buffer.resize(len, 0);
        buffer.as_mut_ptr()
    })
}

#[no_mangle]
pub extern "C" fn output_ptr() -> *const u8 {
    OUTPUT.with(|buffer| buffer.borrow().as_ptr())
}

#[no_mangle]
pub extern "C" fn output_len() -> usize {
    OUTPUT.with(|buffer| buffer.borrow().len())
}

#[no_mangle]
pub extern "C" fn segments_ptr() -> *const u8 {
    SEGMENTS.with(|segments| segments.borrow().as_ptr())
}

#[no_mangle]
pub extern "C" fn segments_len() -> usize {
    SEGMENTS.with(|segments| segments.borrow().len())
}

// Each record is a mode byte, a little-endian u32, and (except for ECI) data.
fn write_segments(segments: &[quircs::Segment]) {
    SEGMENTS.with(|output| {
        let mut output = output.borrow_mut();
        output.clear();
        for segment in segments {
            let (mode, value, bytes) = match segment {
                quircs::Segment::Numeric(bytes) => (1, bytes.len() as u32, Some(bytes)),
                quircs::Segment::Alpha(bytes) => (2, bytes.len() as u32, Some(bytes)),
                quircs::Segment::Byte(bytes) => (4, bytes.len() as u32, Some(bytes)),
                quircs::Segment::Eci(value) => (7, *value, None),
                quircs::Segment::Kanji(bytes) => (8, bytes.len() as u32, Some(bytes)),
            };
            output.push(mode);
            output.extend_from_slice(&value.to_le_bytes());
            if let Some(bytes) = bytes { output.extend_from_slice(bytes); }
        }
    });
}

// Zero means no ECI; otherwise this is the last raw assignment plus one.
#[no_mangle]
pub extern "C" fn output_eci() -> i32 {
    REPORTED_ECI.with(Cell::get)
}

// Returns the matrix width, or zero for invalid or oversized text.
#[no_mangle]
pub extern "C" fn generate() -> usize {
    OUTPUT.with(|output| output.borrow_mut().clear());
    SEGMENTS.with(|segments| segments.borrow_mut().clear());
    INPUT.with(|input| {
        let input = input.borrow();
        if input.is_empty() || input.len() > MAX_TEXT || std::str::from_utf8(&input).is_err() {
            return 0;
        }
        let segments = [QrSegment::make_eci(26), QrSegment::make_bytes(&input)];
        let qr = match QrCode::encode_segments(&segments, QrCodeEcc::Medium) {
            Ok(qr) => qr,
            Err(_) => return 0,
        };
        let width = qr.size() as usize;
        OUTPUT.with(|output| {
            let mut output = output.borrow_mut();
            output.reserve(width * width);
            for y in 0..width {
                for x in 0..width {
                    output.push(u8::from(qr.get_module(x as i32, y as i32)));
                }
            }
        });
        width
    })
}

fn publish(decoded: quircs::Data) -> i32 {
    write_segments(&decoded.segments);
    REPORTED_ECI.with(|eci| eci.set(decoded.eci_assignment.map_or(0, |value| value as i32 + 1)));
    OUTPUT.with(|output| *output.borrow_mut() = decoded.payload);
    1
}

// Returns 1 for decoded payload, 2 for an unsupported mode, 0 for no
// decodable symbol, and -1 for invalid input. A successful candidate wins.
#[no_mangle]
pub extern "C" fn decode(width: usize, height: usize) -> i32 {
    OUTPUT.with(|output| output.borrow_mut().clear());
    SEGMENTS.with(|segments| segments.borrow_mut().clear());
    REPORTED_ECI.with(|eci| eci.set(0));
    if width == 0 || height == 0 || width > MAX_DIMENSION || height > MAX_DIMENSION {
        return -1;
    }
    INPUT.with(|input| {
        let input = input.borrow();
        if width.checked_mul(height) != Some(input.len()) { return -1; }
        let mut decoder = quircs::Quirc::default();
        let mut candidates = decoder.identify(width, height, &input);
        let mut unsupported = false;
        let mut retry_indices = Vec::new();
        let mut index = 0;
        while let Some(candidate) = candidates.next() {
            if let Ok(code) = candidate {
                match code.decode() {
                    Ok(decoded) => return publish(decoded),
                    Err(quircs::DecodeError::UnsupportedMode) => unsupported = true,
                    Err(_) if retry_indices.len() < MAX_FIVE_POINT_RETRIES => retry_indices.push(index),
                    Err(_) => {}
                }
            }
            index += 1;
        }
        // Try every single-point candidate before falling back, preserving existing precedence.
        for index in retry_indices {
            if let Ok(code) = candidates.retry_five(index) {
                if let Ok(decoded) = code.decode() { return publish(decoded); }
            }
        }
        if unsupported { 2 } else { 0 }
    })
}
