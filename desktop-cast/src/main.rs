#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use tao::{
    dpi::PhysicalSize,
    event::{Event, WindowEvent},
    event_loop::{ControlFlow, EventLoop},
    window::WindowBuilder,
};
use wry::WebViewBuilder;

#[cfg(target_os = "windows")]
use wry::WebViewBuilderExtWindows;

struct CliOptions {
    url: String,
    width: u32,
    height: u32,
    frameless: bool,
    always_on_top: bool,
    title: String,
}

fn parse_args() -> CliOptions {
    // Native 1:1 9:16 mobile portrait window — zero CSS zoom or DPR distortion
    let mut opts = CliOptions {
        url: "http://localhost:5188/".to_string(),
        width: 540,
        height: 960,
        frameless: false,
        always_on_top: false,
        title: "BTCUSD M5 Live - TikTok Mobile Cast".to_string(),
    };

    let args: Vec<String> = std::env::args().skip(1).collect();
    let mut i = 0;
    while i < args.len() {
        match args[i].as_str() {
            "--preset" if i + 1 < args.len() => {
                match args[i + 1].to_lowercase().as_str() {
                    "2k" | "qhd" => {
                        opts.width = 1440;
                        opts.height = 2560;
                        opts.frameless = true;
                        opts.title = "BTCUSD M5 Live - TikTok Cast 2K".to_string();
                    }
                    "1080p" | "fhd" => {
                        opts.width = 1080;
                        opts.height = 1920;
                        opts.frameless = true;
                        opts.title = "BTCUSD M5 Live - TikTok Cast 1080p".to_string();
                    }
                    "fit" | "fit-2k" => {
                        opts.width = 540;
                        opts.height = 960;
                        opts.frameless = false;
                        opts.title = "BTCUSD M5 Live - TikTok Mobile Cast".to_string();
                    }
                    _ => {}
                }
                i += 2;
            }
            "--url" if i + 1 < args.len() => {
                opts.url = args[i + 1].clone();
                i += 2;
            }
            "--size" if i + 1 < args.len() => {
                if let Some((w_s, h_s)) = args[i + 1].split_once('x') {
                    if let (Ok(w), Ok(h)) = (w_s.parse::<u32>(), h_s.parse::<u32>()) {
                        opts.width = w.max(360);
                        opts.height = h.max(640);
                    }
                }
                i += 2;
            }
            "--frameless" | "--borderless" => {
                opts.frameless = true;
                i += 1;
            }
            "--top" | "--always-on-top" => {
                opts.always_on_top = true;
                i += 1;
            }
            "--title" if i + 1 < args.len() => {
                opts.title = args[i + 1].clone();
                i += 2;
            }
            _ => {
                i += 1;
            }
        }
    }

    opts
}

fn main() -> wry::Result<()> {
    let opts = parse_args();
    let event_loop = EventLoop::new();

    let window = WindowBuilder::new()
        .with_title(&opts.title)
        .with_inner_size(PhysicalSize::new(opts.width, opts.height))
        .with_min_inner_size(PhysicalSize::new(360, 640))
        .with_decorations(!opts.frameless)
        .with_always_on_top(opts.always_on_top)
        .with_resizable(true)
        .build(&event_loop)
        .expect("Failed to create mobile cast window");

    // Native 1:1 DPI (no forced scale factor or zoom) + GPU rasterization & autoplay audio
    let browser_args =
        "--enable-gpu-rasterization --enable-zero-copy --autoplay-policy=no-user-gesture-required";

    let builder = WebViewBuilder::new()
        .with_url(&opts.url)
        .with_background_color((19, 23, 34, 255))
        .with_devtools(cfg!(debug_assertions));

    #[cfg(target_os = "windows")]
    let builder = builder.with_additional_browser_args(browser_args);

    let _webview = builder.build(&window)?;

    event_loop.run(move |event, _, control_flow| {
        *control_flow = ControlFlow::Wait;

        if let Event::WindowEvent {
            event: WindowEvent::CloseRequested,
            ..
        } = event
        {
            *control_flow = ControlFlow::Exit;
        }
    });
}
