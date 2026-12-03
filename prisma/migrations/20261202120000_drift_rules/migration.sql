-- CreateEnum
CREATE TYPE "DriftRuleType" AS ENUM ('asset_class', 'single_stock', 'sector', 'top10');

-- CreateEnum
CREATE TYPE "DriftStored" AS ENUM ('ok', 'breached');

-- CreateEnum
CREATE TYPE "BandMode" AS ENUM ('absolute', 'relative');

-- CreateTable
CREATE TABLE "drift_rules" (
    "id" SERIAL NOT NULL,
    "type" "DriftRuleType" NOT NULL,
    "label" TEXT NOT NULL,
    "assetClass" TEXT,
    "sector" TEXT,
    "value" DECIMAL(7,4) NOT NULL,
    "width" DECIMAL(7,4) NOT NULL DEFAULT 0,
    "previousStatus" "DriftStored",

    CONSTRAINT "drift_rules_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "drift_settings" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "bandMode" "BandMode" NOT NULL DEFAULT 'absolute',
    "recoveryMargin" DECIMAL(7,4) NOT NULL DEFAULT 0.5,
    "coverageThreshold" DECIMAL(7,4) NOT NULL DEFAULT 90,

    CONSTRAINT "drift_settings_pkey" PRIMARY KEY ("id")
);

