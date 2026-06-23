from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from pathlib import Path

from app.models.task import ConfirmRequest, ExceptionRequest
from app.services.wms_adapter import MockWMSAdapter

app = FastAPI(title="Modern Voice Picking API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

wms = MockWMSAdapter()


@app.get("/api/tasks")
def get_tasks():
    return [t.model_dump() for t in wms.get_all_tasks()]


@app.get("/api/tasks/current")
def get_current_task():
    task = wms.get_current_task()
    if not task:
        return {"task": None, "message": "All tasks complete"}
    return task.model_dump()


@app.post("/api/tasks/{task_id}/start")
def start_task(task_id: str):
    task = wms.start_task(task_id)
    if not task:
        raise HTTPException(404, "Task not found")
    return task.model_dump()


@app.post("/api/tasks/{task_id}/confirm")
def confirm_task(task_id: str, req: ConfirmRequest):
    task = wms.get_task(task_id)
    if not task:
        raise HTTPException(404, "Task not found")

    if req.check_digit and req.check_digit != task.location.check_digit:
        return {"valid": False, "message": "Wrong check digit", "expected": task.location.check_digit}

    if req.qty_picked is not None:
        wms.confirm_task(task_id, req.qty_picked)
        next_task = wms.get_current_task()
        return {
            "valid": True,
            "task": task.model_dump(),
            "next_task": next_task.model_dump() if next_task else None,
            "summary": wms.get_summary().model_dump(),
        }

    return {"valid": True, "message": "Check digit confirmed"}


@app.post("/api/tasks/{task_id}/exception")
def report_exception(task_id: str, req: ExceptionRequest):
    task = wms.get_task(task_id)
    if not task:
        raise HTTPException(404, "Task not found")
    wms.report_exception(task_id, req.type, req.detail, req.qty_available)
    next_task = wms.get_current_task()
    return {
        "task": task.model_dump(),
        "next_task": next_task.model_dump() if next_task else None,
        "summary": wms.get_summary().model_dump(),
    }


@app.post("/api/tasks/{task_id}/skip")
def skip_task(task_id: str):
    task = wms.skip_task(task_id, "Picker skipped")
    if not task:
        raise HTTPException(404, "Task not found")
    next_task = wms.get_current_task()
    return {
        "task": task.model_dump(),
        "next_task": next_task.model_dump() if next_task else None,
    }


@app.get("/api/summary")
def get_summary():
    return wms.get_summary().model_dump()


@app.post("/api/reset")
def reset_session():
    wms.reset()
    return {"message": "Session reset", "tasks": len(wms.get_all_tasks())}


frontend_path = Path(__file__).parent.parent.parent / "frontend"
if frontend_path.exists():
    app.mount("/", StaticFiles(directory=str(frontend_path), html=True), name="frontend")
