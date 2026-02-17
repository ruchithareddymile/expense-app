from typing import Optional
from pydantic import BaseModel, Field


class TransactionCreate(BaseModel):
    amount: float = Field(..., gt=0)
    category: str = Field(..., min_length=1, max_length=50)
    type: str = Field(..., pattern="^(income|expense)$")
    note: Optional[str] = Field(default=None, max_length=200)


class Transaction(TransactionCreate):
    id: int
    created_at: str