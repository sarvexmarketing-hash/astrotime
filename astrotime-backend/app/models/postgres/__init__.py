"""Export all PostgreSQL ORM models for Alembic metadata discovery."""

from app.db.postgres import Base
from app.models.postgres.consultation import (
    AstrologerEarning,
    AstrologerWithdrawal,
    ConsultationBooking,
    PaidChatCharge,
    PayoutAccount,
    PlatformCommission,
)
from app.models.postgres.order import Invoice, Order, PlatformConfig
from app.models.postgres.payment import Payment, PaymentTransaction, PaymentWebhookEvent, Refund
from app.models.postgres.subscription import Subscription, SubscriptionPayment, SubscriptionPlan
from app.models.postgres.user import AstrologerApplication, AstrologerProfile, AuditLog, User, UserSession
from app.models.postgres.wallet import Wallet, WalletTransaction

__all__ = [
    "Base",
    "User",
    "UserSession",
    "AstrologerProfile",
    "AstrologerApplication",
    "AuditLog",
    "Wallet",
    "WalletTransaction",
    "Payment",
    "PaymentTransaction",
    "Refund",
    "PaymentWebhookEvent",
    "SubscriptionPlan",
    "Subscription",
    "SubscriptionPayment",
    "Order",
    "Invoice",
    "PlatformConfig",
    "ConsultationBooking",
    "AstrologerEarning",
    "PaidChatCharge",
    "PayoutAccount",
    "AstrologerWithdrawal",
    "PlatformCommission",
]
