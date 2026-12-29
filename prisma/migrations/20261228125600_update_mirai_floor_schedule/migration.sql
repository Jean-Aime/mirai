UPDATE "Residence"
SET
    "type" = CASE WHEN "floor" IN (5, 6) THEN 'THREE_BR'::"UnitType" ELSE 'TWO_BR'::"UnitType" END,
    "bedrooms" = CASE WHEN "floor" IN (5, 6) THEN 3 ELSE 2 END,
    "floorLabel" = 'Floor ' || "floor"::TEXT,
    "status" = CASE WHEN "floor" IN (1, 2) THEN 'BOOKED'::"UnitStatus" ELSE 'AVAILABLE'::"UnitStatus" END,
    "priceUsd" = CASE "floor"
        WHEN 1 THEN 250000
        WHEN 2 THEN 280000
        WHEN 3 THEN 290000
        WHEN 4 THEN 290000
        WHEN 5 THEN 320000
        WHEN 6 THEN 350000
        ELSE "priceUsd"
    END
WHERE "id" IN (
    'A1', 'A2', 'A3', 'A4', 'A5', 'A6',
    'B1', 'B2', 'B3', 'B4', 'B5', 'B6',
    'C1', 'C2', 'C3', 'C4', 'C5', 'C6'
);

UPDATE "Residence"
SET
    "type" = 'PENTHOUSE'::"UnitType",
    "bedrooms" = 5,
    "floor" = 7,
    "floorLabel" = 'Floor 7 · Penthouse',
    "status" = 'BOOKED'::"UnitStatus",
    "priceUsd" = NULL
WHERE "id" IN ('PH A', 'PH B');

UPDATE "Residence"
SET "status" = 'UNAVAILABLE', "priceUsd" = NULL
WHERE "id" IN ('C7', 'D1', 'D2', 'D3', 'D4', 'D5', 'D6', 'D7');
