use crate::error::{CoreError, CoreResult};
use pbkdf2::pbkdf2_hmac;
use serde::{Deserialize, Serialize};
use sha2::Sha256;

/// Itérations PBKDF2-HMAC-SHA256 pour les mots de passe locaux.
pub const PASSWORD_ITERATIONS: u32 = 210_000;
pub const MIN_PASSWORD_LENGTH: usize = 8;
pub const MAX_PASSWORD_LENGTH: usize = 128;
const SALT_LENGTH: usize = 16;
const HASH_LENGTH: usize = 32;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PasswordRecord {
    pub algorithm: String,
    pub iterations: u32,
    pub salt: String,
    pub hash: String,
}

pub fn validate_password(password: &str) -> CoreResult<()> {
    let length = password.chars().count();
    if length < MIN_PASSWORD_LENGTH {
        return Err(CoreError::InvalidInput(format!(
            "Le mot de passe doit contenir au moins {MIN_PASSWORD_LENGTH} caractères."
        )));
    }
    if length > MAX_PASSWORD_LENGTH {
        return Err(CoreError::InvalidInput(format!(
            "Le mot de passe ne doit pas dépasser {MAX_PASSWORD_LENGTH} caractères."
        )));
    }
    Ok(())
}

pub fn hash_password(password: &str) -> CoreResult<PasswordRecord> {
    hash_password_with_iterations(password, PASSWORD_ITERATIONS)
}

pub fn verify_password(password: &str, record: &PasswordRecord) -> CoreResult<bool> {
    if record.algorithm != "pbkdf2-sha256" || record.iterations == 0 {
        return Ok(false);
    }
    let salt = hex_decode(&record.salt)?;
    let expected = hex_decode(&record.hash)?;
    if salt.len() != SALT_LENGTH || expected.len() != HASH_LENGTH {
        return Ok(false);
    }
    let mut output = [0u8; HASH_LENGTH];
    pbkdf2_hmac::<Sha256>(password.as_bytes(), &salt, record.iterations, &mut output);
    Ok(constant_time_eq(&output, &expected))
}

fn hash_password_with_iterations(password: &str, iterations: u32) -> CoreResult<PasswordRecord> {
    let salt = uuid::Uuid::new_v4().into_bytes();
    let mut output = [0u8; HASH_LENGTH];
    pbkdf2_hmac::<Sha256>(password.as_bytes(), &salt, iterations, &mut output);
    Ok(PasswordRecord {
        algorithm: "pbkdf2-sha256".to_string(),
        iterations,
        salt: hex_encode(&salt),
        hash: hex_encode(&output),
    })
}

fn hex_encode(bytes: &[u8]) -> String {
    let mut output = String::with_capacity(bytes.len() * 2);
    for byte in bytes {
        output.push_str(&format!("{byte:02x}"));
    }
    output
}

fn hex_decode(value: &str) -> CoreResult<Vec<u8>> {
    if value.len() % 2 != 0 {
        return Err(CoreError::InvalidInput(
            "Le mot de passe local est corrompu.".to_string(),
        ));
    }
    let mut output = Vec::with_capacity(value.len() / 2);
    let bytes = value.as_bytes();
    for index in (0..bytes.len()).step_by(2) {
        let high = hex_value(bytes[index])?;
        let low = hex_value(bytes[index + 1])?;
        output.push((high << 4) | low);
    }
    Ok(output)
}

fn hex_value(byte: u8) -> CoreResult<u8> {
    match byte {
        b'0'..=b'9' => Ok(byte - b'0'),
        b'a'..=b'f' => Ok(byte - b'a' + 10),
        b'A'..=b'F' => Ok(byte - b'A' + 10),
        _ => Err(CoreError::InvalidInput(
            "Le mot de passe local est corrompu.".to_string(),
        )),
    }
}

fn constant_time_eq(left: &[u8], right: &[u8]) -> bool {
    if left.len() != right.len() {
        return false;
    }
    let mut difference = 0u8;
    for (left_byte, right_byte) in left.iter().zip(right) {
        difference |= left_byte ^ right_byte;
    }
    difference == 0
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn hashes_and_verifies_a_password() {
        let record = hash_password_with_iterations("mot de passe solide", 1_000).unwrap();
        assert_eq!(record.algorithm, "pbkdf2-sha256");
        assert_eq!(record.salt.len(), SALT_LENGTH * 2);
        assert_eq!(record.hash.len(), HASH_LENGTH * 2);
        assert!(verify_password("mot de passe solide", &record).unwrap());
        assert!(!verify_password("mauvais mot de passe", &record).unwrap());
    }

    #[test]
    fn salts_are_unique() {
        let first = hash_password_with_iterations("même mot de passe", 100).unwrap();
        let second = hash_password_with_iterations("même mot de passe", 100).unwrap();
        assert_ne!(first.salt, second.salt);
        assert_ne!(first.hash, second.hash);
    }

    #[test]
    fn rejects_short_and_long_passwords() {
        assert!(validate_password("court").is_err());
        assert!(validate_password("assez long").is_ok());
        assert!(validate_password(&"a".repeat(MAX_PASSWORD_LENGTH + 1)).is_err());
    }
}
