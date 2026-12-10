import argparse
import getpass
import os

from sqlalchemy.orm import Session

from app.admin import create_or_update_admin
from app.db import get_engine


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Create or update a platform administrator account safely."
    )
    parser.add_argument("--email", required=True, help="Administrator login email")
    parser.add_argument(
        "--name", default="Platform Admin", help="Administrator display name"
    )
    parser.add_argument(
        "--password-env",
        default="",
        help="Optional environment variable name holding the password",
    )
    args = parser.parse_args()

    password = os.environ.get(args.password_env, "") if args.password_env else ""
    if not password:
        password = getpass.getpass("Administrator password (min 10 chars): ")

    with Session(get_engine()) as db:
        admin = create_or_update_admin(
            db, name=args.name, email=args.email, password=password
        )
    print(f"Administrator account ready: {admin.email} (id={admin.id})")


if __name__ == "__main__":
    main()
