from fastapi import FastAPI

app = FastAPI(title="Surco")


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}
