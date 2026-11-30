-- AlterTable
ALTER TABLE "User" ADD COLUMN "createdAt" DATETIME;

-- Users from before this column get the time from their id: a cuid starts
-- with a "c" and the time in milliseconds in base 36. Other ids stay empty.
UPDATE "User" SET "createdAt" =
  (instr('0123456789abcdefghijklmnopqrstuvwxyz', substr("id", 2, 1)) - 1) * 78364164096 +
  (instr('0123456789abcdefghijklmnopqrstuvwxyz', substr("id", 3, 1)) - 1) * 2176782336 +
  (instr('0123456789abcdefghijklmnopqrstuvwxyz', substr("id", 4, 1)) - 1) * 60466176 +
  (instr('0123456789abcdefghijklmnopqrstuvwxyz', substr("id", 5, 1)) - 1) * 1679616 +
  (instr('0123456789abcdefghijklmnopqrstuvwxyz', substr("id", 6, 1)) - 1) * 46656 +
  (instr('0123456789abcdefghijklmnopqrstuvwxyz', substr("id", 7, 1)) - 1) * 1296 +
  (instr('0123456789abcdefghijklmnopqrstuvwxyz', substr("id", 8, 1)) - 1) * 36 +
  (instr('0123456789abcdefghijklmnopqrstuvwxyz', substr("id", 9, 1)) - 1) * 1
WHERE length("id") = 25
  AND "id" GLOB 'c[0-9a-z][0-9a-z][0-9a-z][0-9a-z][0-9a-z][0-9a-z][0-9a-z][0-9a-z]*';
