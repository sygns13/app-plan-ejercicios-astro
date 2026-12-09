# Licencias de modelos 3D (`public/models/`)

Todos los activos 3D incluidos en esta carpeta están bajo licencia de dominio público **Creative Commons Zero v1.0 Universal (CC0 1.0)** y cumplen `RNF-10` y `RNF-14` (sin dependencias de red ni CDNs externos).

## `avatar-hombre.glb` y `avatar-mujer.glb`

- **Paquete original:** Universal Base Characters (Standard)
- **Autor:** Quaternius (Tomás Laulhé — `https://quaternius.com`)
- **Licencia:** **CC0 1.0 Universal** (Public Domain Dedication)
- **URL oficial de la licencia:** `https://creativecommons.org/publicdomain/zero/1.0/`
- **URLs oficiales de origen:**
  - `https://quaternius.com/packs/universalbasecharacters.html`
  - `https://quaternius.itch.io/universal-base-characters`
  - `https://quaternius.com/license.html`
- **Archivos fuente utilizados (`app/assets-src/avatares/quaternius-ubc/`):**
  - Hombre: `Base Characters/Godot - UE/Superhero_Male_FullBody.gltf` + `Base Characters/Textures/T_Superhero_Male_Ligh.png` + `Hairstyles/Rigged to Head Bone/glTF (Godot -Unreal)/Hair_SimpleParted.gltf`
  - Mujer: `Base Characters/Godot - UE/Superhero_Female_FullBody.gltf` + `Base Characters/Textures/T_Superhero_Female_Light_BaseColor.png` + `Hairstyles/Rigged to Head Bone/glTF (Godot -Unreal)/Hair_Buns.gltf`
- **Procesamiento aplicado en el proyecto (`app/scripts/build-avatars.ts`):**
  - Renombrado canónico de huesos a VRM 1.0 Humanoid (`52` huesos articulados + marcadores distales), normalización T-pose y escala antropométrica real (`1.72 m` hombre, `1.62 m` mujer, apoyo plantar en `Y = 0`).
  - Cálculo de atributos por vértice `_REGION`, `_REGION_W` (36 canales musculares) y `_ZONE` (vestimenta deportiva por zonas).
  - Compresión de texturas a **WebP** y geometría con **meshopt** (`EXT_meshopt_compression`).
- **Fecha de descarga e integración:** 2026-12-08
