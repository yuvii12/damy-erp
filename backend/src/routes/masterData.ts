import { Router } from "express";
import { requireAuth, requirePermission } from "../middleware/auth";
import * as customers from "../controllers/customersController";
import * as vendors from "../controllers/vendorsController";
import * as products from "../controllers/productsController";
import * as lookups from "../controllers/lookupsController";

const router = Router();
router.use(requireAuth);

// Customers
router.get("/customers", requirePermission("sales.customer.read"), customers.list);
router.get("/customers/:id", requirePermission("sales.customer.read"), customers.getOne);
router.get("/customers/:id/statement", requirePermission("sales.customer.read"), customers.statement);
router.post("/customers", requirePermission("sales.customer.create"), customers.create);
router.put("/customers/:id", requirePermission("sales.customer.update"), customers.update);
router.delete("/customers/:id", requirePermission("sales.customer.delete"), customers.remove);

// Vendors
router.get("/vendors", requirePermission("purchase.vendor.read"), vendors.list);
router.get("/vendors/:id", requirePermission("purchase.vendor.read"), vendors.getOne);
router.get("/vendors/:id/statement", requirePermission("purchase.vendor.read"), vendors.statement);
router.post("/vendors", requirePermission("purchase.vendor.create"), vendors.create);
router.put("/vendors/:id", requirePermission("purchase.vendor.update"), vendors.update);
router.delete("/vendors/:id", requirePermission("purchase.vendor.delete"), vendors.remove);

// Products
router.get("/products", requirePermission("inventory.product.read"), products.list);
router.get("/products/:id", requirePermission("inventory.product.read"), products.getOne);
router.post("/products", requirePermission("inventory.product.create"), products.create);
router.put("/products/:id", requirePermission("inventory.product.update"), products.update);
router.delete("/products/:id", requirePermission("inventory.product.delete"), products.remove);

// Lookups
router.get("/categories", lookups.listCategories);
router.post("/categories", requirePermission("inventory.product.create"), lookups.createCategory);
router.delete("/categories/:id", requirePermission("inventory.product.delete"), lookups.deleteCategory);
router.get("/brands", lookups.listBrands);
router.post("/brands", requirePermission("inventory.product.create"), lookups.createBrand);
router.get("/units", lookups.listUnits);
router.post("/units", requirePermission("inventory.product.create"), lookups.createUnit);
router.get("/tax-rates", lookups.listTaxRates);
router.post("/tax-rates", requirePermission("org.settings.update"), lookups.createTaxRate);
router.get("/warehouses", requirePermission("inventory.stock.read"), lookups.listWarehouses);
router.post("/warehouses", requirePermission("inventory.warehouse.manage"), lookups.createWarehouse);
router.put("/warehouses/:id", requirePermission("inventory.warehouse.manage"), lookups.updateWarehouse);

export default router;
