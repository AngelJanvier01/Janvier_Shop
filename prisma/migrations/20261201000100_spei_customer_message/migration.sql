-- Existing review notes remain internal. The public message starts empty.
ALTER TABLE "CommercePayment" ADD COLUMN "customerMessage" VARCHAR(1000);
