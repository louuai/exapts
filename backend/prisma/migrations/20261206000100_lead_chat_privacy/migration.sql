-- AlterTable
ALTER TABLE "Lead" ADD COLUMN     "chatToken" TEXT,
ADD COLUMN     "userId" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "Lead_chatToken_key" ON "Lead"("chatToken");

-- CreateIndex
CREATE INDEX "Lead_userId_idx" ON "Lead"("userId");

-- AddForeignKey
ALTER TABLE "Lead" ADD CONSTRAINT "Lead_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- Backfill: give every existing lead a random chat token so its public chat
-- keeps working through the partner's share link (gen_random_uuid is built in
-- since PostgreSQL 13 and uses a cryptographically strong generator).
UPDATE "Lead"
SET "chatToken" = replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '')
WHERE "chatToken" IS NULL;
