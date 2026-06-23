from pydantic import BaseModel
from enum import Enum
from typing import Optional
from datetime import datetime


class TaskStatus(str, Enum):
    PENDING = "pending"
    IN_PROGRESS = "in_progress"
    COMPLETED = "completed"
    SKIPPED = "skipped"
    SHORT = "short"


class Location(BaseModel):
    location_id: str
    aisle: str
    bay: str
    shelf: str
    check_digit: str
    zone: str


class Item(BaseModel):
    item_id: str
    sku: str
    description: str
    uom: str
    fragile: bool


class PickTask(BaseModel):
    task_id: str
    order_id: str
    location: Location
    item: Item
    qty_requested: int
    qty_picked: Optional[int] = None
    status: TaskStatus = TaskStatus.PENDING
    sequence: int
    started_at: Optional[datetime] = None
    completed_at: Optional[datetime] = None


class ConfirmRequest(BaseModel):
    check_digit: Optional[str] = None
    qty_picked: Optional[int] = None


class ExceptionRequest(BaseModel):
    type: str  # "short", "damaged", "not_found", "wrong_location"
    detail: Optional[str] = None
    qty_available: Optional[int] = None


class SessionSummary(BaseModel):
    total_tasks: int
    completed: int
    short_picks: int
    skipped: int
    exceptions: list[dict] = []
