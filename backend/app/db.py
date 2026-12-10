from functools import lru_cache

from sqlalchemy import URL, create_engine, text

from app.config import Settings


@lru_cache
def get_engine():
    settings = Settings()
    url = URL.create(
        "mysql+pymysql",
        username=settings.db_user,
        password=settings.db_password.get_secret_value(),
        host=settings.db_host,
        port=settings.db_port,
        database=settings.db_name,
        query={"charset": "utf8mb4"},
    )
    return create_engine(url, pool_pre_ping=True, connect_args={"connect_timeout": 3})


def check_database():
    with get_engine().connect() as connection:
        connection.execute(text("SELECT 1"))
