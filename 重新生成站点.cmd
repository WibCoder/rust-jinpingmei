@echo off
cd /d "%~dp0"
cargo run --release --bin jpm-export
if errorlevel 1 pause
