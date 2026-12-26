# Third-Party Notices

## WeChat local reader reference implementation

Parts of `wxkey.py` and `sqlcipher.js` are adapted from a local WeChat reader reference implementation by **Leilong**.

- Copyright (c) 2026 Leilong
- License: MIT
- The full MIT license text is included in `LICENSE`.

The reference implementation was used to understand the SQLCipher page format and read-only key extraction. This project does not include WeFlow-Lite source code, branding, assets, or encryption binaries.

## Scope of the adaptation

- Key extraction is intended only for a user's own local WeChat data on their own device.
- Database reading is read-only.
- No decrypted database, key cache, or message content is sent over the network.
