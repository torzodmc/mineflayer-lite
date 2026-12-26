use std::io::{Read, Write};
use flate2::read::ZlibDecoder;
use flate2::write::ZlibEncoder;
use flate2::Compression;
use napi::bindgen_prelude::*;
use napi_derive::napi;
use sha2::{Digest, Sha256};

#[napi(object)]
pub struct VarIntResult {
  pub value: i32,
  pub size: u32,
}

#[napi]
pub fn crc32c_unsigned(bytes: &[u8]) -> u32 {
  crc32c::crc32c(bytes)
}

#[napi]
pub fn sha256_hex(bytes: &[u8]) -> String {
  let mut hasher = Sha256::new();
  hasher.update(bytes);
  let digest = hasher.finalize();
  let mut out = String::with_capacity(64);
  for b in digest {
    use std::fmt::Write as _;
    let _ = write!(&mut out, "{:02x}", b);
  }
  out
}

#[napi]
pub fn deflate_sync(bytes: &[u8]) -> Result<Buffer> {
  let mut encoder = ZlibEncoder::new(Vec::new(), Compression::default());
  encoder
    .write_all(bytes)
    .map_err(|e| Error::from_reason(format!("deflate write failed: {}", e)))?;
  let out = encoder
    .finish()
    .map_err(|e| Error::from_reason(format!("deflate finish failed: {}", e)))?;
  Ok(Buffer::from(out))
}

#[napi]
pub fn inflate_sync(bytes: &[u8]) -> Result<Buffer> {
  let mut decoder = ZlibDecoder::new(bytes);
  let mut out = Vec::new();
  decoder
    .read_to_end(&mut out)
    .map_err(|e| Error::from_reason(format!("inflate failed: {}", e)))?;
  Ok(Buffer::from(out))
}

#[napi]
pub fn peek_leading_var_int(bytes: &[u8]) -> Option<VarIntResult> {
  let mut value: i32 = 0;
  let mut position: u32 = 0;
  let max_len = bytes.len().min(5);
  for (i, &b) in bytes.iter().take(max_len).enumerate() {
    value |= ((b & 0x7f) as i32) << position;
    if (b & 0x80) == 0 {
      return Some(VarIntResult {
        value,
        size: (i + 1) as u32,
      });
    }
    position += 7;
  }
  None
}
