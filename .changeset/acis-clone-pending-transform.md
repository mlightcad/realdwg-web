---
'@mlightcad/data-model': patch
---

Bake rigid pending SAT transforms into the payload when cloning 3DSOLID/REGION entities so copies keep their moved geometry without relying on ephemeral pending state.
