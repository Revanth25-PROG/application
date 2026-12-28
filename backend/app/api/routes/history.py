"""Conversation history CRUD endpoints backed by SQLite."""

from typing import List

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.database.db import get_db
from app.schemas.schemas import (
    ConversationCreate,
    ConversationDetailOut,
    ConversationOut,
    ConversationRename,
)
from app.services.conversation_service import (
    clear_conversation_messages,
    create_conversation,
    delete_conversation,
    get_conversation_detail,
    list_conversations,
    rename_conversation,
)

router = APIRouter(prefix="/api/history", tags=["History"])


@router.get("", response_model=List[ConversationOut])
def get_history(db: Session = Depends(get_db)):
    return list_conversations(db)


@router.post("", response_model=ConversationOut)
def new_conversation(payload: ConversationCreate, db: Session = Depends(get_db)):
    conv = create_conversation(db, title=payload.title or "New Conversation")
    return ConversationOut(
        id=conv.id,
        title=conv.title,
        message_count=0,
        created_at=conv.created_at,
        updated_at=conv.updated_at,
    )


@router.get("/{conversation_id}", response_model=ConversationDetailOut)
def get_conversation(conversation_id: str, db: Session = Depends(get_db)):
    detail = get_conversation_detail(db, conversation_id)
    if not detail:
        raise HTTPException(status_code=404, detail="Conversation not found.")
    return detail


@router.patch("/{conversation_id}", response_model=ConversationOut)
def update_conversation(
    conversation_id: str,
    payload: ConversationRename,
    db: Session = Depends(get_db),
):
    conv = rename_conversation(db, conversation_id, payload.title)
    if not conv:
        raise HTTPException(status_code=404, detail="Conversation not found.")
    detail = get_conversation_detail(db, conversation_id)
    return ConversationOut(
        id=conv.id,
        title=conv.title,
        message_count=detail.message_count if detail else 0,
        created_at=conv.created_at,
        updated_at=conv.updated_at,
    )


@router.post("/{conversation_id}/clear")
def clear_chat(conversation_id: str, db: Session = Depends(get_db)):
    ok = clear_conversation_messages(db, conversation_id)
    if not ok:
        raise HTTPException(status_code=404, detail="Conversation not found.")
    return {"cleared": True, "conversation_id": conversation_id}


@router.delete("/{conversation_id}")
def remove_conversation(conversation_id: str, db: Session = Depends(get_db)):
    ok = delete_conversation(db, conversation_id)
    if not ok:
        raise HTTPException(status_code=404, detail="Conversation not found.")
    return {"deleted": True, "conversation_id": conversation_id}
