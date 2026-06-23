import json
from pathlib import Path
from datetime import datetime
from typing import Optional
from app.models.task import PickTask, Location, Item, TaskStatus, SessionSummary


class MockWMSAdapter:
    """In-memory mock WMS. Replace with real WMS connector for production."""

    def __init__(self):
        self.tasks: list[PickTask] = []
        self.exceptions: list[dict] = []
        self._load_mock_data()

    def _load_mock_data(self):
        data_path = Path(__file__).parent.parent / "data" / "mock_warehouse.json"
        with open(data_path) as f:
            data = json.load(f)

        locations = {loc["location_id"]: Location(**loc) for loc in data["locations"]}
        items = {item["item_id"]: Item(**item) for item in data["items"]}

        for task_data in data["pick_tasks"]:
            task = PickTask(
                task_id=task_data["task_id"],
                order_id=task_data["order_id"],
                location=locations[task_data["location_id"]],
                item=items[task_data["item_id"]],
                qty_requested=task_data["qty_requested"],
                sequence=task_data["sequence"],
            )
            self.tasks.append(task)

        self.tasks.sort(key=lambda t: t.sequence)

    def get_all_tasks(self) -> list[PickTask]:
        return self.tasks

    def get_task(self, task_id: str) -> Optional[PickTask]:
        for task in self.tasks:
            if task.task_id == task_id:
                return task
        return None

    def get_current_task(self) -> Optional[PickTask]:
        for task in self.tasks:
            if task.status in (TaskStatus.PENDING, TaskStatus.IN_PROGRESS):
                return task
        return None

    def start_task(self, task_id: str) -> Optional[PickTask]:
        task = self.get_task(task_id)
        if task:
            task.status = TaskStatus.IN_PROGRESS
            task.started_at = datetime.now()
        return task

    def confirm_task(self, task_id: str, qty_picked: int) -> Optional[PickTask]:
        task = self.get_task(task_id)
        if task:
            task.qty_picked = qty_picked
            if qty_picked < task.qty_requested:
                task.status = TaskStatus.SHORT
            else:
                task.status = TaskStatus.COMPLETED
            task.completed_at = datetime.now()
        return task

    def skip_task(self, task_id: str, reason: str) -> Optional[PickTask]:
        task = self.get_task(task_id)
        if task:
            task.status = TaskStatus.SKIPPED
            task.completed_at = datetime.now()
            self.exceptions.append({
                "task_id": task_id,
                "type": "skip",
                "detail": reason,
                "timestamp": datetime.now().isoformat(),
            })
        return task

    def report_exception(self, task_id: str, exc_type: str, detail: str, qty_available: int = None):
        self.exceptions.append({
            "task_id": task_id,
            "type": exc_type,
            "detail": detail,
            "qty_available": qty_available,
            "timestamp": datetime.now().isoformat(),
        })
        if exc_type == "short" and qty_available is not None:
            self.confirm_task(task_id, qty_available)

    def get_summary(self) -> SessionSummary:
        return SessionSummary(
            total_tasks=len(self.tasks),
            completed=sum(1 for t in self.tasks if t.status == TaskStatus.COMPLETED),
            short_picks=sum(1 for t in self.tasks if t.status == TaskStatus.SHORT),
            skipped=sum(1 for t in self.tasks if t.status == TaskStatus.SKIPPED),
            exceptions=self.exceptions,
        )

    def reset(self):
        self.exceptions.clear()
        self._load_mock_data()
