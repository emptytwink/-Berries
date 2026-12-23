import hashlib, secrets, hmac

class PasswordHasher:
    def hash(self, password):
        salt=secrets.token_bytes(16)
        value=hashlib.scrypt(password.encode(),salt=salt,n=32768,r=8,p=3,maxmem=128*1024*1024)
        return "scrypt-v1$"+salt.hex()+"$"+value.hex()

    def verify(self, encoded, password):
        try:
            version,salt,value=encoded.split("$")
            if version!="scrypt-v1": return False
            actual=hashlib.scrypt(password.encode(),salt=bytes.fromhex(salt),n=32768,r=8,p=3,maxmem=128*1024*1024)
            return hmac.compare_digest(actual,bytes.fromhex(value))
        except (ValueError,TypeError):
            return False
