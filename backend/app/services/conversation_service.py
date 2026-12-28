"""Persistent conversation and message service backed by SQLite."""

from typing import List, Optional

from sqlalchemy import func
from sqlalchemy.orm import Session

from app.models.entities import Conversation, Message, utcnow
from app.schemas.schemas import (
    ConversationDetailOut,
    ConversationOut,
    MessageOut,
    RetrievedSource,
)
from app.utils.helpers import safe_json_loads, serialize_sources


def _to_message_out(msg: Message) -> MessageOut:
    raw_sources = safe_json_loads(msg.sources_json, default=[])
    sources: List[RetrievedSource] = []
    if isinstance(raw_sources, list):
        for item in raw_sources:
            try:
                sources.append(RetrievedSource(**item))
            except Exception:
                continue
    return MessageOut(
        id=msg.id,
        conversation_id=msg.conversation_id,
        role=msg.role,
        content=msg.content,
        sources=sources,
        model_used=msg.model_used,
        has_context=bool(msg.has_context),
        created_at=msg.created_at,
    )


def create_conversation(db: Session, title: str = "New Conversation") -> Conversation:
    conv = Conversation(title=title.strip() or "New Conversation")
    db.add(conv)
    db.commit()
    db.refresh(conv)
    return conv


def list_conversations(db: Session, limit: int = 50) -> List[ConversationOut]:
    rows = (
        db.query(
            Conversation,
            func.count(Message.id).label("msg_count"),
        )
        .outerjoin(Message, Message.conversation_id == Conversation.id)
        .group_by(Conversation.id)
        .order_by(Conversation.updated_at.desc())
        .limit(limit)
        .all()
    )
    return [
        ConversationOut(
            id=conv.id,
            title=conv.title,
            message_count=int(msg_count),
            created_at=conv.created_at,
            updated_at=conv.updated_at,
        )
        for conv, msg_count in rows
    ]


def get_conversation_detail(db: Session, conversation_id: str) -> Optional[ConversationDetailOut]:
    conv = db.query(Conversation).filter(Conversation.id == conversation_id).first()
    if not conv:
        return None
    messages = (
        db.query(Message)
        .filter(Message.conversation_id == conversation_id)
        .order_by(Message.created_at.asc())
        .all()
    )
    return ConversationDetailOut(
        id=conv.id,
        title=conv.title,
        message_count=len(messages),
        created_at=conv.created_at,
        updated_at=conv.updated_at,
        messages=[_to_message_out(m) for m in messages],
    )


def rename_conversation(db: Session, conversation_id: str, title: str) -> Optional[Conversation]:
    conv = db.query(Conversation).filter(Conversation.id == conversation_id).first()
    if not conv:
        return None
    conv.title = title.strip()
    conv.updated_at = utcnow()
    db.commit()
    db.refresh(conv)
    return conv


def delete_conversation(db: Session, conversation_id: str) -> bool:
    conv = db.query(Conversation).filter(Conversation.id == conversation_id).first()
    if not conv:
        return False
    db.delete(conv)
    db.commit()
    return True


def add_message(
    db: Session,
    conversation_id: str,
    role: str,
    content: str,
    sources: Optional[List[RetrievedSource]] = None,
    model_used: Optional[str] = None,
    has_context: bool = True,
) -> MessageOut:
    sources_payload = [s.model_dump() for s in (sources or [])]
    msg = Message(
        conversation_id=conversation_id,
        role=role,
        content=content,
        sources_json=serialize_sources(sources_payload) if sources_payload else None,
        model_used=model_used,
        has_context=1 if has_context else 0,
    )
    db.add(msg)
    conv = db.query(Conversation).filter(Conversation.id == conversation_id).first()
    if conv:
        conv.updated_at = utcnow()
    db.commit()
    db.refresh(msg)
    return _to_message_out(msg)


def get_history_for_prompt(db: Session, conversation_id: str, limit: int = 8) -> List[dict]:
    msgs = (
        db.query(Message)
        .filter(Message.conversation_id == conversation_id)
        .order_by(Message.created_at.desc())
        .limit(limit)
        .all()
    )
    msgs.reverse()
    return [{"role": m.role, "content": m.content} for m in msgs]


def clear_conversation_messages(db: Session, conversation_id: str) -> bool:
    conv = db.query(Conversation).filter(Conversation.id == conversation_id).first()
    if not conv:
        return False
    db.query(Message).filter(Message.conversation_id == conversation_id).delete()
    conv.updated_at = utcnow()
    db.commit()
    return True
