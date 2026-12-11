use qrcodegen::{QrCode, QrCodeEcc, QrSegment};
use std::cell::{Cell, RefCell};

const MAX_TEXT: usize = 600;
const MAX_DIMENSION: usize = 640;
const MAX_IMAGE: usize = MAX_DIMENSION * MAX_DIMENSION;

thread_local! {
    static INPUT: RefCell<Vec<u8>> = const { RefCell::new(Vec::new()) };
    static OUTPUT: RefCell<Vec<u8>> = const { RefCell::new(Vec::new()) };
    static REPORTED_ECI: Cell<i32> = const { Cell::new(0) };
}

#[no_mangle]
pub extern "C" fn contract_version() -> u32 { 1 }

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

// Zero means the decoder did not report an ECI; it does not prove one was absent.
#[no_mangle]
pub extern "C" fn output_eci() -> i32 {
    REPORTED_ECI.with(Cell::get)
}

// Returns the matrix width, or zero for invalid or oversized text.
#[no_mangle]
pub extern "C" fn generate() -> usize {
    OUTPUT.with(|output| output.borrow_mut().clear());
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

// Returns 1 for decoded payload, 0 for no code, and -1 for invalid input.
#[no_mangle]
pub extern "C" fn decode(width: usize, height: usize) -> i32 {
    OUTPUT.with(|output| output.borrow_mut().clear());
    REPORTED_ECI.with(|eci| eci.set(0));
    if width == 0 || height == 0 || width > MAX_DIMENSION || height > MAX_DIMENSION {
        return -1;
    }
    INPUT.with(|input| {
        let input = input.borrow();
        if width.checked_mul(height) != Some(input.len()) { return -1; }
        let mut decoder = quircs::Quirc::default();
        for code in decoder.identify(width, height, &input).flatten() {
            if let Ok(decoded) = code.decode() {
                REPORTED_ECI.with(|eci| eci.set(decoded.eci.map_or(0, |value| value as i32)));
                OUTPUT.with(|output| *output.borrow_mut() = decoded.payload);
                return 1;
            }
        }
        0
    })
}
