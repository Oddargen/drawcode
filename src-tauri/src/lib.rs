/* DrawCode desktop shell.

   The window loads the same static files as the web app. There is no IPC
   bridge and no native API surface, so the editor runs exactly as it does in
   a browser tab. */

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .run(tauri::generate_context!())
        .expect("DrawCode failed to start");
}
