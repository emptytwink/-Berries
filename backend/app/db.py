import os
from sqlalchemy import create_engine, event
from sqlalchemy.orm import DeclarativeBase, sessionmaker

URL = os.getenv("DATABASE_URL", "sqlite:///./lavzon.db")
engine = create_engine(URL, connect_args={"check_same_thread": False, "timeout": 30} if URL.startswith("sqlite") else {}, pool_pre_ping=True)
Session = sessionmaker(engine, expire_on_commit=False)

class Base(DeclarativeBase):
    pass

@event.listens_for(engine, "connect")
def sqlite_settings(connection, _):
    if URL.startswith("sqlite"):
        connection.execute("PRAGMA foreign_keys=ON")
        connection.execute("PRAGMA busy_timeout=30000")

def begin_write(db):
    # SQLite has no row locks. Acquire its writer lock before any reads.
    if URL.startswith("sqlite"):
        db.connection().exec_driver_sql("BEGIN IMMEDIATE")
