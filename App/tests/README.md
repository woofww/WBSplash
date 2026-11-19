# Native WebView smoke test

Run from the repository root in PowerShell after installing frontend dependencies and Rust/MSVC:

The automatic runner is `npm --prefix App run test:desktop`. It builds the frontend and native test executable, imposes a timeout and checks the generated report. The equivalent manual commands are:

```powershell
npm --prefix App run build
cargo build --manifest-path App/src-tauri/Cargo.toml --features native-smoke
$env:WBSPLASH_NATIVE_SMOKE = '1'
$env:WBSPLASH_SMOKE_REPORT = "$PWD\App\test-output\tauri-report.json"
& .\App\src-tauri\target\debug\wbsplash.exe
Remove-Item Env:WBSPLASH_NATIVE_SMOKE, Env:WBSPLASH_SMOKE_REPORT
```

The executable opens a real system WebView, executes the production UI and Rust IPC, and exits with a report. It uses an isolated temporary configuration/Pictures folder, separate cache subdirectories, a generated PNG source, and a dedicated test credential. It checks asset protocol loading, preview decoding and focus restoration, native save bytes, credential persistence/removal, cache cleaning and theme data. The production build does not include the test script or report command.

File chooser interaction, real Unsplash requests, manual animation quality and macOS are separate acceptance checks. A passing smoke report does not verify them. Reports go to the ignored `test-output/` directory.
