SpectralKey DEMO zero-knowledge layer (served as static files, loaded only when the guardians are asked).
sk-zk.bundle.js  = esbuild 0.24.2 bundle of @semaphore-protocol/core 4.14.5 (audited PSE protocol; verification keys of
                   the public Semaphore trusted-setup ceremony are inside the package). Source: entry.js in the lab.
semaphore-16.*   = official proving artifacts, https://snark-artifacts.pse.dev/semaphore/4.13.0/ (SHA256SUMS.txt).
A wrong proving artifact can only produce proofs that fail verification; soundness rests on the bundled verification key.
