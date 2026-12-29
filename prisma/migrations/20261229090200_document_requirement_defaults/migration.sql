-- Default document requirement templates. Staff can edit, deactivate or add
-- more from the admin buyer panel; they are copied into each case request.
INSERT INTO "BuyerDocumentRequirement"
    ("id", "key", "type", "title", "reason", "allowedFormats", "maxSizeMb", "isActive", "sortOrder", "updatedAt")
VALUES
    ('req-identity', 'identity-document', 'IDENTITY', 'Identity document', 'Required so the MIRAI team can review who is applying to buy. Upload alone does not verify identity.', ARRAY['pdf','jpg','jpeg','png'], 10, true, 1, CURRENT_TIMESTAMP),
    ('req-address', 'proof-of-address', 'PROOF_OF_ADDRESS', 'Proof of address', 'Required to confirm your contact address for the buyer review.', ARRAY['pdf','jpg','jpeg','png'], 10, true, 2, CURRENT_TIMESTAMP),
    ('req-payment', 'payment-receipt', 'PAYMENT_RECEIPT', 'Payment receipt or transfer evidence', 'Required so staff can reconcile a payment you report. Submission does not confirm payment.', ARRAY['pdf','jpg','jpeg','png'], 10, true, 3, CURRENT_TIMESTAMP)
ON CONFLICT ("key") DO NOTHING;
