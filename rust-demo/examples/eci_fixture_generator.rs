use qrcodegen::{Mask, QrCode, QrCodeEcc, QrSegment, Version};

fn main() {
    let cases = vec![
        ("utf8", vec![QrSegment::make_eci(26), QrSegment::make_bytes("Hello 世界".as_bytes())]),
        ("latin1", vec![QrSegment::make_eci(3), QrSegment::make_bytes(&[0xc3, 0xa9])]),
        ("mixed_latin1_utf8", vec![
            QrSegment::make_eci(3), QrSegment::make_bytes(&[0xc3, 0xa9]),
            QrSegment::make_eci(26), QrSegment::make_bytes("Hi 世界".as_bytes()),
        ]),
        ("eci_170", vec![QrSegment::make_eci(170), QrSegment::make_bytes(b"Test")]),
        ("binary_899", vec![QrSegment::make_eci(899), QrSegment::make_bytes(&[0x00, 0xff, 0x80])]),
        ("unknown_99", vec![QrSegment::make_eci(99), QrSegment::make_bytes(b"Test")]),
        ("unknown_999999", vec![QrSegment::make_eci(999_999), QrSegment::make_bytes(b"Test")]),
        ("no_eci", vec![QrSegment::make_bytes("你好".as_bytes())]),
        ("invalid_utf8", vec![QrSegment::make_eci(26), QrSegment::make_bytes(&[0xff, 0xfe])]),
        ("mixed_modes", vec![
            QrSegment::make_numeric("123"), QrSegment::make_alphanumeric("ABC"),
            QrSegment::make_eci(26), QrSegment::make_bytes("世界".as_bytes()),
        ]),
    ];

    println!("{{\"schemaVersion\":1,\"generator\":\"qrcodegen 1.8.0\",\"qrVersion\":5,\"ecc\":\"M\",\"mask\":2,\"samples\":[");
    for (index, (id, segments)) in cases.iter().enumerate() {
        let qr = QrCode::encode_segments_advanced(
            segments, QrCodeEcc::Medium, Version::new(5), Version::new(5),
            Some(Mask::new(2)), false,
        ).expect("fixture must fit QR version 5");
        let n = qr.size();
        let mut modules = String::with_capacity((n * n) as usize);
        for y in 0..n {
            for x in 0..n {
                modules.push(if qr.get_module(x, y) { '1' } else { '0' });
            }
        }
        if index != 0 { println!(","); }
        print!("{{\"id\":\"{id}\",\"size\":{n},\"modules\":\"{modules}\"}}");
    }
    println!("]}}");
}
