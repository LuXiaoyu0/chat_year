# Third-Party Notices

## WeChat local reader reference implementation

Parts of `wxkey.py` and `sqlcipher.js` are adapted from a local WeChat reader reference implementation by **Leilong**.

- Copyright (c) 2026 Leilong
- License: MIT
- The full MIT license text is included in `LICENSE`.

The reference implementation was used to understand the SQLCipher page format and read-only key extraction. This project does not include WeFlow-Lite source code, branding, assets, or encryption binaries.

## Portable runtimes downloaded on first launch

The launcher downloads official runtime archives on first use; runtime binaries are not bundled in this repository.

- Node.js `v24.19.0` (`node-v24.19.0-win-x64.zip`)
  - Project: https://nodejs.org/
  - License: MIT
  - SHA-256: `57f71ab3652e797d84acddc79c81cc9ff1c6ddb2a1974cdb83f00fee9bff4c73`
- Python `3.11.9` embeddable package (`python-3.11.9-embed-amd64.zip`)
  - Project: https://www.python.org/
  - License: Python Software Foundation License 2.0
  - SHA-256: `009d6bf7e3b2ddca3d784fa09f90fe54336d5b60f0e0f305c37f400bf83cfd3b`

## Scope of the adaptation

- Key extraction is intended only for a user's own local WeChat data on their own device.
- Database reading is read-only.
- No decrypted database, key cache, or message content is sent over the network.
