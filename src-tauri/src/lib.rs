use std::path::Path;
use std::sync::Mutex;
use tauri::menu::{Menu, MenuItem};
use tauri::tray::{MouseButton, TrayIconBuilder, TrayIconEvent};
use tauri::{LogicalSize, Manager, Size, State};

struct LaunchFilesState(Mutex<Vec<String>>);

#[derive(serde::Serialize)]
pub struct FileChunkResult {
    pub content: String,
    pub offset: u64,
    pub next_offset: u64,
    pub total_size: u64,
    pub encoding: String,
    pub eof: bool,
}

#[derive(serde::Serialize)]
pub struct LargeSearchHit {
    pub offset: u64,
    pub preview: String,
    pub percent: f64,
}

#[derive(serde::Serialize)]
pub struct LargeSearchResult {
    pub hits: Vec<LargeSearchHit>,
    pub truncated: bool,
}

#[derive(serde::Serialize)]
pub struct UpdateCheckResult {
    pub has_update: bool,
    pub current_version: String,
    pub latest_version: String,
    pub release_notes: String,
    pub download_url: String,
    pub html_url: String,
}

#[derive(serde::Serialize, serde::Deserialize)]
pub struct PrinterInfo {
    pub name: String,
    pub is_default: bool,
    pub status: String,
    pub location: String,
    pub comment: String,
}

#[derive(serde::Serialize)]
pub struct FileHashResult {
    pub md5: String,
    pub sha256: String,
    pub file_size: u64,
}

fn parse_version_tuple(v: &str) -> (u32, u32, u32) {
    let clean = v.trim().trim_start_matches(['v', 'V']);
    let parts: Vec<u32> = clean
        .split('.')
        .map(|s| s.split('-').next().unwrap_or("0").parse::<u32>().unwrap_or(0))
        .collect();
    (
        *parts.first().unwrap_or(&0),
        *parts.get(1).unwrap_or(&0),
        *parts.get(2).unwrap_or(&0),
    )
}

fn encode_search_needle(query: &str, encoding: &str, case_sensitive: bool) -> Vec<u8> {
    let text = if case_sensitive {
        query.to_string()
    } else {
        query.to_lowercase()
    };
    match encoding.to_uppercase().as_str() {
        "GBK" => encoding_rs::GBK.encode(&text).0.into_owned(),
        "UTF-16LE" => {
            let mut out = Vec::with_capacity(text.len() * 2);
            for u in text.encode_utf16() {
                out.extend_from_slice(&u.to_le_bytes());
            }
            out
        }
        _ => text.into_bytes(),
    }
}

fn decode_preview_snippet(bytes: &[u8], encoding: &str) -> String {
    let raw = match encoding.to_uppercase().as_str() {
        "GBK" => encoding_rs::GBK.decode(bytes).0.into_owned(),
        "UTF-16LE" => {
            let start = if bytes.len() % 2 != 0 { 1 } else { 0 };
            let u16s: Vec<u16> = bytes[start..]
                .chunks_exact(2)
                .map(|c| u16::from_le_bytes([c[0], c[1]]))
                .collect();
            String::from_utf16_lossy(&u16s)
        }
        _ => String::from_utf8_lossy(bytes).into_owned(),
    };
    raw.replace('\r', "")
        .replace('\n', " ↵ ")
        .trim()
        .to_string()
}

#[tauri::command]
async fn compute_file_hash(path: String) -> Result<FileHashResult, String> {
    tokio::task::spawn_blocking(move || {
        use md5::{Digest as Md5Digest, Md5};
        use sha2::Sha256;
        use std::io::Read;

        let mut file = std::fs::File::open(&path).map_err(|e| format!("打开文件失败: {}", e))?;
        let file_size = file.metadata().map_err(|e| e.to_string())?.len();

        let mut md5_hasher = Md5::new();
        let mut sha256_hasher = Sha256::new();
        let mut buf = vec![0u8; 1024 * 1024]; // 1MB 分块流式读取，支持超大文件

        loop {
            let n = file.read(&mut buf).map_err(|e| format!("读取文件失败: {}", e))?;
            if n == 0 {
                break;
            }
            md5_hasher.update(&buf[..n]);
            sha256_hasher.update(&buf[..n]);
        }

        let md5_hex = format!("{:x}", md5_hasher.finalize());
        let sha256_hex = format!("{:x}", sha256_hasher.finalize());

        Ok(FileHashResult {
            md5: md5_hex,
            sha256: sha256_hex,
            file_size,
        })
    })
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
fn get_windows_printers() -> Result<Vec<PrinterInfo>, String> {
    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        use std::process::Command;
        let ps_script = r#"
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
Add-Type -AssemblyName System.Drawing
$defName = (New-Object System.Drawing.Printing.PrinterSettings).PrinterName
$list = @()
if (Get-Command Get-Printer -ErrorAction SilentlyContinue) {
    $printers = Get-Printer
    foreach ($p in $printers) {
        $st = switch ($p.PrinterStatus) {
            'Normal' { '就绪' }
            'Paused' { '已暂停' }
            'Error'  { '错误' }
            'Offline'{ '脱机' }
            default  { '就绪' }
        }
        $list += [PSCustomObject]@{
            name = [string]$p.Name
            is_default = ($p.Name -eq $defName)
            status = $st
            location = [string]$p.Location
            comment = [string]$p.Comment
        }
    }
} else {
    foreach ($name in [System.Drawing.Printing.PrinterSettings]::InstalledPrinters) {
        $list += [PSCustomObject]@{
            name = [string]$name
            is_default = ($name -eq $defName)
            status = '就绪'
            location = ''
            comment = ''
        }
    }
}
$list | ConvertTo-Json -Compress
"#;
        let output = Command::new("powershell")
            .args(["-NoProfile", "-NonInteractive", "-Command", ps_script])
            .creation_flags(0x08000000)
            .output()
            .map_err(|e| e.to_string())?;

        let raw = String::from_utf8_lossy(&output.stdout).trim().to_string();
        if raw.is_empty() || raw == "null" {
            return Ok(Vec::new());
        }
        if raw.starts_with('[') {
            serde_json::from_str::<Vec<PrinterInfo>>(&raw).map_err(|e| e.to_string())
        } else {
            let single = serde_json::from_str::<PrinterInfo>(&raw).map_err(|e| e.to_string())?;
            Ok(vec![single])
        }
    }
    #[cfg(not(target_os = "windows"))]
    {
        Ok(Vec::new())
    }
}

#[tauri::command]
fn open_printer_properties(printer_name: String) -> Result<(), String> {
    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        use std::process::Command;
        let safe_name = printer_name.replace('"', "");
        Command::new("rundll32")
            .args(["printui.dll,PrintUIEntry", "/e", "/n", &safe_name])
            .creation_flags(0x08000000)
            .spawn()
            .map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[tauri::command]
fn print_document(
    content: String,
    title: String,
    printer_name: Option<String>,
    copies: u32,
    collate: bool,
    font_family: String,
    font_size: f32,
    print_to_file_path: Option<String>,
) -> Result<(), String> {
    let copy_count = copies.max(1) as usize;

    if let Some(file_path) = print_to_file_path {
        let lines: Vec<&str> = content.split("\r\n").flat_map(|s| s.split('\n')).collect();
        let page_chunks: Vec<String> = lines
            .chunks(55)
            .map(|chunk| chunk.join("\r\n"))
            .collect();
        let mut final_pages = Vec::new();
        if collate {
            for _ in 0..copy_count {
                final_pages.extend(page_chunks.iter().cloned());
            }
        } else {
            for page in &page_chunks {
                for _ in 0..copy_count {
                    final_pages.push(page.clone());
                }
            }
        }
        let output = if final_pages.is_empty() {
            String::new()
        } else {
            final_pages.join("\r\n\x0C\r\n")
        };
        std::fs::write(&file_path, output.as_bytes()).map_err(|e| e.to_string())?;
        return Ok(());
    }

    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        use std::process::Command;

        let tmp_dir = std::env::temp_dir();
        let tmp_file = tmp_dir.join(format!("editfast_print_{}.txt", std::process::id()));
        std::fs::write(&tmp_file, content.as_bytes()).map_err(|e| e.to_string())?;

        let tmp_path_str = tmp_file.to_string_lossy().replace('\'', "''");
        let safe_printer = printer_name.unwrap_or_default().replace('\'', "''");
        let safe_title = title.replace('\'', "''");
        let primary_font = font_family
            .split(',')
            .next()
            .unwrap_or("Consolas")
            .trim()
            .trim_matches(['\'', '"'])
            .replace('\'', "''");

        let ps_script = format!(
            r#"
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
Add-Type -AssemblyName System.Drawing
$text = [System.IO.File]::ReadAllText('{tmp_path}', [System.Text.Encoding]::UTF8)
$lines = $text -split "`r`n|`r|`n"
$doc = New-Object System.Drawing.Printing.PrintDocument
$doc.DocumentName = '{doc_title}'
if ('{printer}' -ne '') {{ $doc.PrinterSettings.PrinterName = '{printer}' }}
$doc.PrinterSettings.Copies = 1
$font = New-Object System.Drawing.Font('{font_name}', {font_size})
$script:pages = $null
$script:pageQueue = $null
$script:queueIdx = 0
$doc.add_PrintPage({{
    param($sender, $e)
    $lineHeight = $font.GetHeight($e.Graphics)
    $linesPerPage = [Math]::Max(1, [Math]::Floor($e.MarginBounds.Height / $lineHeight))
    if ($null -eq $script:pageQueue) {{
        $basePages = @()
        for ($i = 0; $i -lt $lines.Length; $i += $linesPerPage) {{
            $end = [Math]::Min($lines.Length - 1, $i + $linesPerPage - 1)
            $basePages += ,($lines[$i..$end])
        }}
        if ($basePages.Count -eq 0) {{ $basePages += ,(@('')) }}
        $script:pageQueue = @()
        if (${collate}) {{
            for ($c = 0; $c -lt {copies}; $c++) {{
                foreach ($pg in $basePages) {{ $script:pageQueue += ,$pg }}
            }}
        }} else {{
            foreach ($pg in $basePages) {{
                for ($c = 0; $c -lt {copies}; $c++) {{ $script:pageQueue += ,$pg }}
            }}
        }}
    }}
    $curLines = $script:pageQueue[$script:queueIdx]
    $brush = [System.Drawing.Brushes]::Black
    $fmt = New-Object System.Drawing.StringFormat
    for ($row = 0; $row -lt $curLines.Length; $row++) {{
        $y = $e.MarginBounds.Top + ($row * $lineHeight)
        $rect = New-Object System.Drawing.RectangleF($e.MarginBounds.Left, $y, $e.MarginBounds.Width, $lineHeight)
        $e.Graphics.DrawString($curLines[$row], $font, $brush, $rect, $fmt)
    }}
    $script:queueIdx++
    $e.HasMorePages = ($script:queueIdx -lt $script:pageQueue.Count)
}})
$doc.Print()
$font.Dispose()
$doc.Dispose()
"#,
            tmp_path = tmp_path_str,
            doc_title = safe_title,
            printer = safe_printer,
            copies = copy_count,
            collate = if collate { "true" } else { "false" },
            font_name = if primary_font.is_empty() { "Consolas" } else { &primary_font },
            font_size = font_size.max(8.0)
        );

        let output = Command::new("powershell")
            .args(["-NoProfile", "-NonInteractive", "-Command", &ps_script])
            .creation_flags(0x08000000)
            .output();

        let _ = std::fs::remove_file(&tmp_file);
        let out = output.map_err(|e| e.to_string())?;
        if !out.status.success() {
            return Err(String::from_utf8_lossy(&out.stderr).to_string());
        }
    }
    Ok(())
}

#[tauri::command]
async fn check_github_update() -> Result<UpdateCheckResult, String> {
    let current_version = env!("CARGO_PKG_VERSION").to_string();
    let api_url = "https://api.github.com/repos/zhoujunzhao/EditFast/releases/latest";

    let client = reqwest::Client::builder()
        .user_agent("EditFast-Updater")
        .timeout(std::time::Duration::from_secs(15))
        .build()
        .map_err(|e| e.to_string())?;

    let resp = client
        .get(api_url)
        .send()
        .await
        .map_err(|e| format!("网络请求失败: {}", e))?;

    if !resp.status().is_success() {
        return Err(format!("GitHub API 返回状态异常: {}", resp.status()));
    }

    let json: serde_json::Value = resp.json().await.map_err(|e| e.to_string())?;
    let tag_name = json["tag_name"].as_str().unwrap_or("").to_string();
    let latest_version = tag_name.trim_start_matches(['v', 'V']).to_string();
    let release_notes = json["body"].as_str().unwrap_or("").to_string();
    let html_url = json["html_url"]
        .as_str()
        .unwrap_or("https://github.com")
        .to_string();

    // 优先查找 Release 附件中的 .exe 单文件直链
    // 优先查找 Release 附件中匹配 editfast 的 .exe 单文件直链
    let mut download_url = String::new();
    if let Some(assets) = json["assets"].as_array() {
        let exe_assets: Vec<&serde_json::Value> = assets
            .iter()
            .filter(|a| a["name"].as_str().unwrap_or("").to_lowercase().ends_with(".exe"))
            .collect();
        let target_asset = exe_assets
            .iter()
            .find(|a| a["name"].as_str().unwrap_or("").to_lowercase().contains("editfast"))
            .or_else(|| exe_assets.first());
        if let Some(asset) = target_asset {
            download_url = asset["browser_download_url"].as_str().unwrap_or("").to_string();
        }
    }


    let has_update = !latest_version.is_empty()
        && parse_version_tuple(&latest_version) > parse_version_tuple(&current_version);

    Ok(UpdateCheckResult {
        has_update,
        current_version,
        latest_version,
        release_notes,
        download_url,
        html_url,
    })
}

#[tauri::command]
async fn download_and_install_update(
    app: tauri::AppHandle,
    download_url: String,
) -> Result<(), String> {
    use futures_util::StreamExt;
    use std::io::Write;
    use tauri::Emitter;

    if download_url.is_empty() {
        return Err("未找到可用的更新包下载地址".to_string());
    }

    let current_exe = std::env::current_exe().map_err(|e| e.to_string())?;
    let update_tmp_path = current_exe.with_extension("exe.update");
    let backup_old_path = current_exe.with_extension("exe.old");

    let client = reqwest::Client::builder()
        .user_agent("EditFast-Updater")
        .build()
        .map_err(|e| e.to_string())?;

    let resp = client
        .get(&download_url)
        .send()
        .await
        .map_err(|e| format!("下载请求失败: {}", e))?;

    if !resp.status().is_success() {
        return Err(format!("下载失败，HTTP 状态码: {}", resp.status()));
    }

    let total_size = resp.content_length().unwrap_or(0);
    let mut file = std::fs::File::create(&update_tmp_path).map_err(|e| e.to_string())?;
    let mut stream = resp.bytes_stream();
    let mut downloaded: u64 = 0;
    let mut last_percent: u64 = 0;

    while let Some(chunk) = stream.next().await {
        let data = chunk.map_err(|e| format!("读取数据流失败: {}", e))?;
        file.write_all(&data).map_err(|e| e.to_string())?;
        downloaded += data.len() as u64;

        if total_size > 0 {
            let percent = (downloaded * 100) / total_size;
            if percent != last_percent {
                last_percent = percent;
                let _ = app.emit("update-download-progress", percent);
            }
        }
    }
    file.flush().map_err(|e| e.to_string())?;
    drop(file);

    // Windows 原地热替换：旧 exe 改名为 .old，新 exe 改名为原名，然后拉起新进程
    if backup_old_path.exists() {
        let _ = std::fs::remove_file(&backup_old_path);
    }
    std::fs::rename(&current_exe, &backup_old_path)
        .map_err(|e| format!("重命名旧程序失败: {}", e))?;

    if let Err(e) = std::fs::rename(&update_tmp_path, &current_exe) {
        // 若替换失败则回滚旧程序
        let _ = std::fs::rename(&backup_old_path, &current_exe);
        return Err(format!("替换新程序失败: {}", e));
    }

    let _ = std::process::Command::new(&current_exe).spawn();
    app.exit(0);
    Ok(())
}

#[tauri::command]
fn search_large_file(
    path: String,
    query: String,
    encoding: String,
    case_sensitive: bool,
    max_results: Option<usize>,
) -> Result<LargeSearchResult, String> {
    use std::io::Read;

    if query.is_empty() {
        return Ok(LargeSearchResult {
            hits: Vec::new(),
            truncated: false,
        });
    }

    let mut file = std::fs::File::open(&path).map_err(|e| e.to_string())?;
    let total_size = file.metadata().map_err(|e| e.to_string())?.len();
    if total_size == 0 {
        return Ok(LargeSearchResult {
            hits: Vec::new(),
            truncated: false,
        });
    }

    let needle = encode_search_needle(&query, &encoding, case_sensitive);
    if needle.is_empty() {
        return Ok(LargeSearchResult {
            hits: Vec::new(),
            truncated: false,
        });
    }

    let limit = max_results.unwrap_or(500).min(2000);
    let chunk_size: usize = 4 * 1024 * 1024;
    let overlap = needle.len().saturating_sub(1);
    let mut window: Vec<u8> = Vec::with_capacity(chunk_size + overlap);
    let mut read_buf = vec![0u8; chunk_size];
    let mut file_offset: u64 = 0;
    let mut hits = Vec::new();
    let mut truncated = false;

    loop {
        let n = file.read(&mut read_buf).map_err(|e| e.to_string())?;
        let is_eof = n == 0;
        if !is_eof {
            window.extend_from_slice(&read_buf[..n]);
        }
        if window.is_empty() {
            break;
        }

        let search_buf: Vec<u8> = if case_sensitive {
            window.clone()
        } else {
            window.iter().map(|b| b.to_ascii_lowercase()).collect()
        };

        // 到达文件末尾时扫描整个剩余缓冲区，防止最后 overlap 字节漏检
        let search_limit = if is_eof {
            window.len()
        } else if window.len() > overlap {
            window.len() - overlap
        } else {
            0
        };

        let mut pos = 0;
        while pos < search_limit {
            if let Some(rel) = search_buf[pos..]
                .windows(needle.len())
                .position(|w| w == needle.as_slice())
            {
                let match_idx = pos + rel;
                let abs_offset = file_offset + (match_idx as u64);

                let ctx_start = match_idx.saturating_sub(48);
                let ctx_end = (match_idx + needle.len() + 64).min(window.len());
                let preview = decode_preview_snippet(&window[ctx_start..ctx_end], &encoding);
                let percent = ((abs_offset as f64 / total_size as f64) * 1000.0).round() / 10.0;

                hits.push(LargeSearchHit {
                    offset: abs_offset,
                    preview,
                    percent,
                });

                if hits.len() >= limit {
                    truncated = true;
                    return Ok(LargeSearchResult { hits, truncated });
                }

                pos = match_idx + needle.len();
            } else {
                break;
            }
        }

        if is_eof {
            break;
        }

        if window.len() > overlap {
            let keep_from = window.len() - overlap;
            file_offset += keep_from as u64;
            window.drain(..keep_from);
        }
    }

    Ok(LargeSearchResult { hits, truncated })
}

fn extract_valid_files(args: impl Iterator<Item = String>) -> Vec<String> {
    let current_exe = std::env::current_exe().ok();
    args.filter(|arg| {
        if arg.starts_with('-') {
            return false;
        }
        let path = Path::new(arg);
        if !path.is_file() {
            return false;
        }
        if let Some(ref exe) = current_exe {
            if let (Ok(p1), Ok(p2)) = (std::fs::canonicalize(path), std::fs::canonicalize(exe)) {
                if p1 == p2 {
                    return false;
                }
            }
        }
        true
    })
        .collect()
}

fn restore_window_size(app: &tauri::App) {
    let Ok(exe_dir) = get_exe_dir() else { return };
    let config_file = Path::new(&exe_dir).join("config").join("config.json");

    let Ok(content) = std::fs::read_to_string(config_file) else { return };
    let Ok(json) = serde_json::from_str::<serde_json::Value>(&content) else { return };

    let Some(win_state) = json.get("windowState") else { return };
    let Some(window) = app.get_webview_window("main") else { return };

    if let (Some(w), Some(h)) = (
        win_state.get("width").and_then(|v| v.as_f64()),
        win_state.get("height").and_then(|v| v.as_f64()),
    ) {
        if w >= 400.0 && h >= 300.0 {
            let _ = window.set_size(Size::Logical(LogicalSize::new(w, h)));
            let _ = window.center();
        }
    }

    if win_state
        .get("maximized")
        .and_then(|v| v.as_bool())
        .unwrap_or(false)
    {
        let _ = window.maximize();
    }
    if json
        .get("appSettings")
        .and_then(|s| s.get("alwaysOnTop"))
        .and_then(|v| v.as_bool())
        .unwrap_or(false)
    {
        let _ = window.set_always_on_top(true);
    }
}

#[tauri::command]
fn get_exe_dir() -> Result<String, String> {
    let exe_path = std::env::current_exe().map_err(|e| e.to_string())?;
    let exe_dir = exe_path
        .parent()
        .ok_or_else(|| "无法获取可执行文件所在目录".to_string())?;
    Ok(exe_dir.to_string_lossy().to_string())
}

#[tauri::command]
fn open_file_in_explorer(path: String) -> Result<(), String> {
    let target = Path::new(&path);
    if !target.exists() {
        return Err("文件不存在或已被移动".to_string());
    }

    #[cfg(target_os = "windows")]
    {
        use std::process::Command;
        Command::new("explorer")
            .arg(format!("/select,{}", path))
            .spawn()
            .map_err(|e| format!("打开资源管理器失败: {}", e))?;
    }
    Ok(())
}

#[tauri::command]
fn open_terminal_at_file(path: String) -> Result<(), String> {
    let target = Path::new(&path);
    let dir = if target.is_dir() {
        target
    } else {
        target
            .parent()
            .ok_or_else(|| "无法获取文件所在目录".to_string())?
    };

    if !dir.exists() {
        return Err("目标目录不存在".to_string());
    }

    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        use std::process::Command;
        let dir_str = dir.to_string_lossy().to_string();
        // 优先尝试 Windows Terminal (wt.exe)，未安装时回退到 PowerShell
        let wt_res = Command::new("wt.exe")
            .args(["-d", &dir_str])
            .spawn();
        if wt_res.is_err() {
            Command::new("cmd")
                .args(["/c", "start", "powershell", "-NoExit", "-Command", &format!("Set-Location -LiteralPath '{}'", dir_str.replace('\'', "''"))])
                .creation_flags(0x08000000)
                .spawn()
                .map_err(|e| format!("打开终端失败: {}", e))?;
        }
    }
    Ok(())
}

#[tauri::command]
fn get_app_authors() -> String {
    env!("CARGO_PKG_AUTHORS").replace(':', ", ")
}

#[tauri::command]
fn get_system_fonts() -> Vec<String> {
    let source = font_kit::source::SystemSource::new();
    let Ok(mut families) = source.all_families() else {
        return Vec::new();
    };
    families.retain(|name| !name.starts_with('@') && !name.trim().is_empty());
    families.sort_by_key(|a| a.to_lowercase());
    families.dedup();
    families
}

#[tauri::command]
fn take_launch_files(state: State<LaunchFilesState>) -> Vec<String> {
    std::mem::take(&mut *state.0.lock().unwrap())
}

#[tauri::command]
fn check_windows_context_menu() -> Result<bool, String> {
    #[cfg(target_os = "windows")]
    {
        use winreg::enums::*;
        use winreg::RegKey;
        let hkcu = RegKey::predef(HKEY_CURRENT_USER);
        let exists = hkcu
            .open_subkey("Software\\Classes\\*\\shell\\EditFast")
            .is_ok();
        return Ok(exists);
    }
    #[cfg(not(target_os = "windows"))]
    {
        Ok(false)
    }
}

#[tauri::command]
fn toggle_windows_context_menu(enable: bool, menu_title: String) -> Result<bool, String> {
    #[cfg(target_os = "windows")]
    {
        use winreg::enums::*;
        use winreg::RegKey;
        let hkcu = RegKey::predef(HKEY_CURRENT_USER);
        let shell_path = "Software\\Classes\\*\\shell\\EditFast";

        if enable {
            let exe_path = std::env::current_exe().map_err(|e| e.to_string())?;
            let exe_str = exe_path.to_string_lossy().to_string();

            let (key, _) = hkcu.create_subkey(shell_path).map_err(|e| e.to_string())?;
            key.set_value("", &menu_title).map_err(|e| e.to_string())?;
            key.set_value("Icon", &format!("\"{}\"", exe_str))
                .map_err(|e| e.to_string())?;
            key.set_value("MultiSelectModel", &"Player")
                .map_err(|e| e.to_string())?;

            let (cmd_key, _) = key.create_subkey("command").map_err(|e| e.to_string())?;
            cmd_key
                .set_value("", &format!("\"{}\" \"%1\"", exe_str))
                .map_err(|e| e.to_string())?;
            Ok(true)
        } else {
            let _ = hkcu.delete_subkey_all(shell_path);
            Ok(false)
        }
    }
    #[cfg(not(target_os = "windows"))]
    {
        let _ = (enable, menu_title);
        Ok(false)
    }
}

#[tauri::command]
fn write_file_with_encoding(path: String, content: String, encoding: String) -> Result<(), String> {
    let clean_content = content.strip_prefix('\u{FEFF}').unwrap_or(&content);
    let bytes: Vec<u8> = match encoding.to_uppercase().as_str() {
        "UTF-16LE" => {
            let mut out = Vec::with_capacity(2 + clean_content.len() * 2);
            out.extend_from_slice(&[0xFF, 0xFE]);
            for u in clean_content.encode_utf16() {
                out.extend_from_slice(&u.to_le_bytes());
            }
            out
        }
        "GBK" => {
            let (encoded, _, _) = encoding_rs::GBK.encode(clean_content);
            encoded.into_owned()
        }
        "ASCII" => clean_content
            .chars()
            .map(|c| if c.is_ascii() { c as u8 } else { b'?' })
            .collect(),
        _ => clean_content.as_bytes().to_vec(),
    };

    std::fs::write(&path, bytes).map_err(|e| e.to_string())
}

#[tauri::command]
fn read_file_chunk(
    path: String,
    offset: u64,
    max_bytes: usize,
    encoding: Option<String>,
) -> Result<FileChunkResult, String> {
    use std::io::{Read, Seek, SeekFrom};

    let mut file = std::fs::File::open(&path).map_err(|e| e.to_string())?;
    let total_size = file.metadata().map_err(|e| e.to_string())?.len();

    let resolved_encoding = match encoding {
        Some(enc) if !enc.trim().is_empty() => enc.to_uppercase(),
        _ => {
            let probe_len = std::cmp::min(65536, total_size) as usize;
            let mut probe_buf = vec![0u8; probe_len];
            file.read_exact(&mut probe_buf).map_err(|e| e.to_string())?;
            if probe_buf.starts_with(&[0xFF, 0xFE]) {
                "UTF-16LE".to_string()
            } else if probe_buf.starts_with(&[0xEF, 0xBB, 0xBF]) {
                "UTF-8".to_string()
            } else {
                let mut check_end = probe_len;
                while check_end > 0 && (probe_buf[check_end - 1] & 0b1100_0000) == 0b1000_0000 {
                    check_end -= 1;
                }
                if check_end > 0 && (probe_buf[check_end - 1] & 0b1000_0000) != 0 {
                    check_end -= 1;
                }
                match std::str::from_utf8(&probe_buf[..check_end]) {
                    Ok(_) => {
                        if probe_buf[..check_end].iter().all(|&b| b <= 0x7F) && check_end > 0 {
                            "ASCII".to_string()
                        } else {
                            "UTF-8".to_string()
                        }
                    }
                    Err(_) => "GBK".to_string(),
                }
            }
        }
    };

    let mut start_offset = offset;
    if resolved_encoding == "UTF-16LE" {
        if start_offset < 2 && total_size >= 2 {
            start_offset = 2;
        } else if start_offset % 2 != 0 {
            start_offset -= 1;
        }
    } else if (resolved_encoding == "UTF-8" || resolved_encoding == "ASCII") && start_offset == 0 {
        let mut bom = [0u8; 3];
        file.seek(SeekFrom::Start(0)).map_err(|e| e.to_string())?;
        if file.read_exact(&mut bom).is_ok() && bom == [0xEF, 0xBB, 0xBF] {
            start_offset = 3;
        }
    }

    if start_offset >= total_size {
        return Ok(FileChunkResult {
            content: String::new(),
            offset: total_size,
            next_offset: total_size,
            total_size,
            encoding: resolved_encoding,
            eof: true,
        });
    }

    file.seek(SeekFrom::Start(start_offset))
        .map_err(|e| e.to_string())?;
    let mut read_len = std::cmp::min(max_bytes as u64, total_size - start_offset) as usize;
    if resolved_encoding == "UTF-16LE"
        && read_len % 2 != 0
        && start_offset + (read_len as u64) < total_size
    {
        read_len -= 1;
    }

    let mut buffer = vec![0u8; read_len];
    file.read_exact(&mut buffer).map_err(|e| e.to_string())?;

    let mut valid_len = read_len;
    if start_offset + (read_len as u64) < total_size {
        if resolved_encoding == "UTF-16LE" {
            let mut i = read_len;
            while i >= 2 {
                if buffer[i - 2] == b'\n' && buffer[i - 1] == 0x00 {
                    valid_len = i;
                    break;
                }
                i -= 2;
            }
        } else if let Some(pos) = buffer.iter().rposition(|&b| b == b'\n') {
            valid_len = pos + 1;
        }
    }

    let mut skip_head = 0usize;
    if start_offset > 3 {
        if resolved_encoding == "UTF-16LE" {
            let mut i = 0;
            while i + 1 < valid_len {
                if buffer[i] == b'\n' && buffer[i + 1] == 0x00 {
                    skip_head = i + 2;
                    break;
                }
                i += 2;
            }
        } else if let Some(pos) = buffer[..valid_len].iter().position(|&b| b == b'\n') {
            skip_head = pos + 1;
        }
    }

    let slice = &buffer[skip_head..valid_len];
    let content = match resolved_encoding.as_str() {
        "GBK" => encoding_rs::GBK.decode(slice).0.into_owned(),
        "UTF-16LE" => {
            let u16s: Vec<u16> = slice
                .chunks_exact(2)
                .map(|c| u16::from_le_bytes([c[0], c[1]]))
                .collect();
            String::from_utf16_lossy(&u16s)
        }
        _ => String::from_utf8_lossy(slice).into_owned(),
    };

    let actual_offset = start_offset + (skip_head as u64);
    let next_offset = start_offset + (valid_len as u64);
    Ok(FileChunkResult {
        content,
        offset: actual_offset,
        next_offset,
        total_size,
        encoding: resolved_encoding,
        eof: next_offset >= total_size,
    })
}

#[tauri::command]
fn format_code_with_cli(language: String, code: String) -> Result<String, String> {
    use std::io::Write;
    use std::process::{Command, Stdio};

    let (bin, args): (&str, Vec<&str>) = match language.as_str() {
        "go" => ("gofmt", vec![]),
        "rust" => ("rustfmt", vec!["--emit", "stdout"]),
        "cpp" => ("clang-format", vec![]),
        "python" => ("ruff", vec!["format", "-"]),
        "java" => ("clang-format", vec!["--assume-filename=Main.java"]),
        _ => return Err("NO_CLI_FOR_LANG".to_string()),
    };

    let mut cmd = Command::new(bin);
    cmd.args(&args)
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());

    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(0x08000000); // CREATE_NO_WINDOW，防止闪出黑框
    }

    let mut child = cmd
        .spawn()
        .map_err(|_| format!("CLI_NOT_FOUND:{}", bin))?;

    if let Some(mut stdin) = child.stdin.take() {
        stdin
            .write_all(code.as_bytes())
            .map_err(|e| e.to_string())?;
    }

    let output = child.wait_with_output().map_err(|e| e.to_string())?;
    if output.status.success() {
        String::from_utf8(output.stdout).map_err(|e| e.to_string())
    } else {
        Err(String::from_utf8_lossy(&output.stderr).to_string())
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {

    // 启动时清理上次更新残留的旧版本备份文件
    if let Ok(exe) = std::env::current_exe() {
        let old_exe = exe.with_extension("exe.old");
        if old_exe.exists() {
            let _ = std::fs::remove_file(old_exe);
        }
    }

    let initial_files = extract_valid_files(std::env::args().skip(1));

    #[allow(unused_mut)]
    let mut builder = tauri::Builder::default();

    #[cfg(all(
        not(debug_assertions),
        not(any(target_os = "android", target_os = "ios"))
    ))]
    {
        use tauri::Emitter;
        builder = builder.plugin(tauri_plugin_single_instance::init(|app, args, _cwd| {
            let files = extract_valid_files(args.into_iter());
            if !files.is_empty() {
                let _ = app.emit("single-instance-open", files);
            }
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.unminimize();
                let _ = window.show();
                let _ = window.set_focus();
            }
        }));
    }

    builder
        .manage(LaunchFilesState(Mutex::new(initial_files)))
        .setup(move |app| {
            restore_window_size(app);

            let quit_i = MenuItem::with_id(app, "tray-quit", "退出", true, None::<&str>).unwrap();
            let menu = Menu::with_id_and_items(app, "tray-menu", &[&quit_i]).unwrap();
            let _tray = TrayIconBuilder::new()
                .icon(app.default_window_icon().unwrap().clone())
                .show_menu_on_left_click(false)
                .menu(&menu)
                .tooltip("EditFast \n 无它,唯记事本耳。")
                .on_menu_event(|app_handle, event| {
                    if event.id.as_ref() == "tray-quit" {
                        if app_handle.tray_by_id("tray-menu").is_some() {
                            let _ = app_handle.remove_tray_by_id("tray-menu");
                        }
                        app_handle.exit(0);
                    }
                })
                .on_tray_icon_event(|tray, event| {
                    if let TrayIconEvent::DoubleClick { button, .. } = event {
                        if button == MouseButton::Left {
                            let app = tray.app_handle();
                            if let Some(window) = app.get_webview_window("main") {
                                let _ = window.show();
                                let _ = window.unminimize();
                                let _ = window.set_focus();
                            }
                        }
                    }
                })
                .build(app)?;

            Ok(())
        })
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_clipboard_manager::init())
        .invoke_handler(tauri::generate_handler![
            get_exe_dir,
            get_app_authors,
            get_system_fonts,
            take_launch_files,
            check_windows_context_menu,
            toggle_windows_context_menu,
            write_file_with_encoding,
            read_file_chunk,
            search_large_file,
            check_github_update,
            download_and_install_update,
            format_code_with_cli,
            get_windows_printers,
            open_printer_properties,
            print_document,
            compute_file_hash,
            open_file_in_explorer,
            open_terminal_at_file
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
