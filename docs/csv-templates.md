# CSV templates

UTF-8, comma-separated, one header row. Download the same files from `GET /api/v1/datasets/templates/{fileType}` while signed in. `fileType` is `PRODUCTS`, `STORES`, `SALES`, or `INVENTORY`.

Dates are `YYYY-MM-DD`. Amounts and quantities are non-negative decimals with up to 4 places (for example `12.5` or `12.5000`). `externalId` values are unique per dataset.

Import products and stores before sales or inventory. A dataset becomes `READY` when it has at least one product, one store, and one sales line. Inventory is optional.

## PRODUCTS

| Column     | Required | Notes                                       |
| ---------- | -------- | ------------------------------------------- |
| externalId | yes      | Stable id from the source system, max 64    |
| name       | yes      | Max 200                                     |
| category   | yes      | Category name. Created if it does not exist |
| unitPrice  | yes      | Non-negative decimal                        |
| unitCost   | yes      | Non-negative decimal                        |

```csv
externalId,name,category,unitPrice,unitCost
sku-001,House Burger,Mains,12.5000,4.2500
sku-002,Lemonade,Drinks,3.0000,0.4000
```

## STORES

| Column     | Required | Notes              |
| ---------- | -------- | ------------------ |
| externalId | yes      | Unique per dataset |
| name       | yes      | Max 200            |

```csv
externalId,name
store-downtown,Downtown Flagship
store-harbor,Harbor Mall
```

## SALES

| Column            | Required | Notes                                       |
| ----------------- | -------- | ------------------------------------------- |
| businessDate      | yes      | `YYYY-MM-DD`                                |
| storeExternalId   | yes      | Must match a store already in the dataset   |
| productExternalId | yes      | Must match a product already in the dataset |
| quantity          | yes      | Greater than 0                              |
| netAmount         | yes      | Non-negative decimal                        |
| grossAmount       | yes      | Non-negative decimal                        |
| checkRef          | yes      | Check or ticket id, max 64                  |

```csv
businessDate,storeExternalId,productExternalId,quantity,netAmount,grossAmount,checkRef
2025-06-02,store-downtown,sku-001,2,25.0000,27.5000,chk-1001
2025-06-02,store-harbor,sku-002,1,3.0000,3.3000,chk-1002
```

## INVENTORY

| Column            | Required | Notes                                       |
| ----------------- | -------- | ------------------------------------------- |
| snapshotDate      | yes      | `YYYY-MM-DD`                                |
| storeExternalId   | yes      | Must match a store already in the dataset   |
| productExternalId | yes      | Must match a product already in the dataset |
| onHandQty         | yes      | Non-negative decimal. Zero is allowed       |
| reorderLevel      | yes      | Non-negative decimal                        |

```csv
snapshotDate,storeExternalId,productExternalId,onHandQty,reorderLevel
2025-06-02,store-downtown,sku-001,40,12
2025-06-02,store-harbor,sku-002,8,10
```

## Rejection rules

- A header that does not match, including column order, rejects the whole file. The dataset status is left unchanged.
- A bad data row is skipped. The import summary counts it and stores the first 100 reasons (`row` is the line number in the file, starting at 1 for the header).
- A second upload of the same product or store `externalId` rejects that row. Sales and inventory rows are appended.
- Files larger than `UPLOAD_MAX_MB` (default 50) are rejected with HTTP 413.
