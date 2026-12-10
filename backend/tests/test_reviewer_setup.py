import secrets

import pytest
from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session

from app.models import Admin, Base, Organization
from app.organizations import hasher
from app.reviewer_setup import create_accounts


def test_local_reviewer_accounts_keep_separate_passwords_and_never_reset(tmp_path):
    engine = create_engine("sqlite://")
    Base.metadata.create_all(engine)
    first, second = secrets.token_urlsafe(24), secrets.token_urlsafe(24)
    with Session(engine) as db:
        create_accounts(db, first, second, tmp_path)
        org = db.scalar(select(Organization))
        admin = db.scalar(select(Admin))
        assert hasher.verify(org.password_hash, first)
        assert hasher.verify(admin.password_hash, second)
        assert (tmp_path / org.logo).is_file()
        with pytest.raises(ValueError, match="already exists"):
            create_accounts(db, second, first, tmp_path)
        assert len(list(tmp_path.iterdir())) == 1
