# Compilar el APK en la nube (GitHub Actions)

## Por qué

El sandbox de desarrollo a veces **no trae Java ni el SDK de Android**, y su red
solo llega a GitHub (ni Google Maven, ni services.gradle.org, ni apt). Para que
el APK se pueda compilar igual, el build vive en **GitHub Actions**: sus
máquinas traen Java, el SDK y salen a la red sin restricciones.

## Lo que falta (un paso de la dueña del repo)

Empujar un archivo en `.github/workflows/` exige el permiso **`workflows`** de la
conexión de GitHub de Arena; sin él, GitHub rechaza el push con:

> refusing to allow a GitHub App to create or update workflow … without
> `workflows` permission

**Opción A (recomendada):** reconectar GitHub en Arena concediendo permiso de
workflows; con eso, este repositorio empuja el archivo solo.

**Opción B (sin reconectar):** crear el archivo a mano en la web:
`https://github.com/jhojanmilan2048-spec/G.md` → **Add file → Create new file** →
ruta `.github/workflows/build-apk.yml` → pegar el contenido de abajo →
**Commit changes**.

## El archivo `.github/workflows/build-apk.yml`

```yaml
name: build-apk

# Compila el APK debug en la nube. El sandbox de desarrollo no siempre tiene
# Java/SDK (y su red solo llega a GitHub), así que el build vive aquí.
on:
  workflow_dispatch:
  push:
    branches: [ "arena/**" ]
    paths:
      - "MarionettAssistant/**"
      - ".github/workflows/build-apk.yml"

concurrency:
  group: build-apk-${{ github.ref }}
  cancel-in-progress: true

jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4

      - uses: actions/setup-java@v4
        with:
          distribution: temurin
          java-version: "17"

      - name: Plataforma Android 36
        run: |
          yes | sdkmanager "platforms;android-36" >/dev/null
          sdkmanager --list_installed | grep -E "platforms;android-36|build-tools" || true

      - name: Compilar APK debug
        working-directory: MarionettAssistant
        run: |
          chmod +x gradlew
          ./gradlew assembleDebug --no-daemon --stacktrace

      - uses: actions/upload-artifact@v4
        with:
          name: apk-debug
          path: MarionettAssistant/app/build/outputs/apk/debug/app-debug.apk
          if-no-files-found: error
```

## Cómo se usa después

1. Cada push a `arena/**` que toque `MarionettAssistant/**` compila solo.
2. También se puede disparar a mano: **Actions → build-apk → Run workflow**
   (o `gh workflow run build-apk --ref arena/3e6c26aa-g-md`).
3. El APK queda en el artefacto **`apk-debug`** de la corrida:
   `gh run download <id> -n apk-debug` → ZIP/SHA-256/Release de siempre.
