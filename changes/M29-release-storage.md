### Windows release checks (M29)

- Every build verifies the installer and portable ZIP against the checksums before publication. Releases still include both downloads and the indexed checksum file.
- An additional copy in GitHub Actions is optional and expires after one day. The optional upload cannot be tested while the storage quota is full.
