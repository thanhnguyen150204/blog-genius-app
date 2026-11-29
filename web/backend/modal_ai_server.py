"""
Blog Genius — Shared Team Fine-Tuned AI Server on Modal (Serverless T4 GPU).

Hosts all team GGUF models from Hugging Face Hub behind one fixed OpenAI-compatible
HTTPS endpoint (/v1/chat/completions) with Volume caching and scale-to-zero.

Quick deploy:
    pip install modal
    python -m modal setup
    python -m modal deploy web/backend/modal_ai_server.py
"""

import os
import shutil
import subprocess
import time
import urllib.request

import modal

# Add teammate (repo_id, gguf_filename) pairs here and re-deploy when ready.
TEAM_MODELS = [
    ("Thanh150204/blogenius-qwen-vi-title-gguf", "blogenius-qwen-vi-q4_k_m.gguf"),
    # ("teammate1/blogenius-keyword-gguf", "blogenius-keyword-q4_k_m.gguf"),
    # ("teammate3/blogenius-autofix-gguf", "blogenius-autofix-q4_k_m.gguf"),
]

MODEL_DIR = "/models"
PORT = 8000
MINUTES = 60

app = modal.App("blogenius-team-ai")
volume = modal.Volume.from_name("blogenius-gguf-cache", create_if_missing=True)

llama_image = (
    modal.Image.from_registry("ghcr.io/ggml-org/llama.cpp:server-cuda", add_python="3.11")
    .entrypoint([])
    .pip_install("huggingface_hub")
)


def _sync_models_to_volume() -> None:
    """Download missing team GGUF files from Hugging Face and store real files on Volume."""
    from huggingface_hub import hf_hub_download

    os.makedirs(MODEL_DIR, exist_ok=True)
    downloaded = False

    for repo_id, filename in TEAM_MODELS:
        target_path = os.path.join(MODEL_DIR, filename)
        if not os.path.exists(target_path):
            print(f"Downloading {repo_id}/{filename} to Modal Volume...")
            cached_file = hf_hub_download(repo_id=repo_id, filename=filename)
            shutil.copyfile(cached_file, target_path)
            downloaded = True

    if downloaded:
        volume.commit()


@app.server(
    image=llama_image,
    gpu="T4",
    volumes={MODEL_DIR: volume},
    port=PORT,
    startup_timeout=5 * MINUTES,
    scaledown_window=120,
    min_containers=0,
    unauthenticated=True,
)
class TeamModelServer:
    @modal.enter()
    def start_server(self) -> None:
        """Start llama-server in router mode and wait until /health responds HTTP 200."""
        _sync_models_to_volume()

        binary = shutil.which("llama-server") or "/app/llama-server"
        cmd = [
            binary,
            "--models-dir",
            MODEL_DIR,
            "--models-max",
            "3",
            "--host",
            "0.0.0.0",
            "--port",
            str(PORT),
            "--ctx-size",
            "2048",
            "-ngl",
            "99",
        ]
        self.proc = subprocess.Popen(cmd)

        health_url = f"http://127.0.0.1:{PORT}/health"
        deadline = time.time() + (4 * MINUTES)
        while time.time() < deadline:
            if self.proc.poll() is not None:
                raise RuntimeError(f"llama-server exited early with code {self.proc.returncode}")
            try:
                with urllib.request.urlopen(health_url, timeout=2) as resp:
                    if resp.status == 200:
                        return
            except Exception:
                time.sleep(1)

        raise TimeoutError("Timed out waiting for llama-server /health check.")

    @modal.exit()
    def stop_server(self) -> None:
        """Terminate llama-server cleanly when scaling down."""
        if getattr(self, "proc", None) and self.proc.poll() is None:
            self.proc.terminate()
            try:
                self.proc.wait(timeout=10)
            except subprocess.TimeoutExpired:
                self.proc.kill()
