# Miori runtime model

Run node tools/rig/export.mjs from the repository root after supplying the original personal portrait under apps/desktop/public/miori.png. The generated model and WebGL weight data are excluded from Git. The source portrait has dimensions 1199 by 1312. Control coordinates are specific to that art. The script generates reference poses and uses sparse groups of adjacent triangles with identical active controls. For each group it bakes the combinations of the applicable parameter endpoints.

moc3writer.mjs comes from [Stretchy Studio](https://github.com/MangoLion/stretchystudio/blob/24a83a27ba43e43e9d2e3de5e33994594e6199c2/src/io/live2d/moc3writer.js). The local change adds a section binding hook so export.mjs can supply multiple parameter bindings. See LICENSE.

Verification uses an isolated Python 3.13 environment with live2d-py 1.1.1, numpy, glfw, PyOpenGL and Pillow. Run tools/rig/verify.py and tools/rig/render.py with that interpreter from the root. Both use a hidden OpenGL context. The first compares every vertex on each control target. The second renders two validation frames from the model. The desktop renderer uses WebGL with matching control data. No Cubism runtime is shipped with the app.
