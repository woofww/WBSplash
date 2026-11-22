# Native WebView smoke test

Run from the repository root after installing frontend dependencies and Rust/MSVC:

```powershell
npm --prefix App run test:desktop
```

The runner builds the frontend and native test executable, creates a unique workspace directory and checks the generated report. Use the runner instead of launching the test executable directly: it supplies the required `WBSPLASH_SMOKE_ROOT` and report path, isolates the Windows WebView profile, and imposes a timeout.

All application-controlled test files stay under the ignored repository-root `Temp/`:

- `Temp/Rust/`: Rust unit-test fixtures; individual temporary directories are released after each test.
- `Temp/Native-smoke/Run-<timestamp>-<pid>/`: independent configuration, Pictures, Images, Metadata, Windows WebView profile and generated PNG fixture. Runs are retained for inspection.
- `Temp/Reports/tauri-report.json`: latest smoke report, including actual runtime paths. The runner checks that configuration, image cache, metadata and Pictures belong to the selected run.

The executable uses the production UI and Rust IPC, a generated photo and a dedicated test credential. It checks asset loading, immediate thumbnail previews, detail upgrade/cancellation, drag continuity, save bytes, credential storage, cache cleaning, themes and update-card interaction. The production build does not include the test script, report command or workspace image-scope override.

The Windows CI job uploads `Temp/Reports/tauri-report.json`. OS credential tests still use the system vault and remove the test credential on normal completion. File chooser interaction, real Unsplash requests, full-device frame pacing and macOS remain separate acceptance checks. Old OS temporary directories are not moved or deleted automatically.
