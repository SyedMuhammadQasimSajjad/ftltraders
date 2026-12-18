const ALLOWED_CATEGORIES = new Set([
    "laptop",
    "business",
    "budget",
    "gaming",
    "apple",
    "general",
    "student",
    "ultrabook",
    "workstation",
    "accessories",
    "hardware",
    "projectors",
    "printers",
    "lcd-monitors",
    "led-monitors",
    "curved-led-monitors",
    "gaming-led-monitors",
    "desktop-pcs",
    "gaming-pcs",
]);

function normalizeSpecsJson(specs) {
    if (specs === undefined || specs === null) return null;
    if (Array.isArray(specs)) return JSON.stringify(specs);
    if (typeof specs === "string") {
        const trimmed = specs.trim();
        if (!trimmed) return null;
        try {
            const parsed = JSON.parse(trimmed);
            return Array.isArray(parsed) ? JSON.stringify(parsed) : JSON.stringify([trimmed]);
        } catch {
            const lines = trimmed
                .split(/\r?\n|•/)
                .map((s) => s.trim())
                .filter(Boolean);
            return JSON.stringify(lines);
        }
    }
    return JSON.stringify(specs);
}

function serializeProduct(row) {
    let specs = [];
    if (row.specs_json) {
        try {
            const parsed = JSON.parse(row.specs_json);
            specs = Array.isArray(parsed) ? parsed : [];
        } catch {
            specs = [];
        }
    }
    return {
        ...row,
        specs,
        cod_available: Boolean(row.cod_available),
        is_featured_gadget: Boolean(row.is_featured_gadget),
    };
}

export async function onRequestGet({ request, env }) {
    try {
        const url = new URL(request.url);
        const category = url.searchParams.get("category");
        const subCategory = url.searchParams.get("sub_category");
        const brand = url.searchParams.get("brand");
        const condition = url.searchParams.get("condition");
        const screenSize = url.searchParams.get("screen_size");
        const refreshRate = url.searchParams.get("refresh_rate");
        const stockStatus = url.searchParams.get("stock_status");
        const featuredGadget = url.searchParams.get("featured_gadget");
        const minPrice = url.searchParams.get("min_price");
        const maxPrice = url.searchParams.get("max_price");

        const where = [];
        const binds = [];

        if (category) {
            where.push("category = ?");
            binds.push(category);
        }
        if (subCategory) {
            where.push("sub_category = ?");
            binds.push(subCategory);
        }
        if (brand) {
            where.push("LOWER(brand) = LOWER(?)");
            binds.push(brand);
        }
        if (condition) {
            where.push("condition = ?");
            binds.push(condition);
        }
        if (screenSize) {
            where.push("screen_size = ?");
            binds.push(screenSize);
        }
        if (refreshRate) {
            where.push("refresh_rate = ?");
            binds.push(refreshRate);
        }
        if (stockStatus) {
            where.push("stock_status = ?");
            binds.push(stockStatus);
        }
        if (featuredGadget === "1" || featuredGadget === "true") {
            where.push("is_featured_gadget = 1");
        }
        if (minPrice !== null && minPrice !== "" && !Number.isNaN(Number(minPrice))) {
            where.push("price >= ?");
            binds.push(Number(minPrice));
        }
        if (maxPrice !== null && maxPrice !== "" && !Number.isNaN(Number(maxPrice))) {
            where.push("price <= ?");
            binds.push(Number(maxPrice));
        }

        const sql =
            where.length > 0
                ? `SELECT * FROM products WHERE ${where.join(" AND ")} ORDER BY id ASC`
                : "SELECT * FROM products ORDER BY id ASC";

        const stmt = binds.length > 0 ? env.DB.prepare(sql).bind(...binds) : env.DB.prepare(sql);
        const { results } = await stmt.all();

        return Response.json((results || []).map(serializeProduct));
    } catch (err) {
        return Response.json({ error: "Server error fetching products: " + err.message }, { status: 500 });
    }
}

export async function onRequestPost({ request, env }) {
    try {
        const data = await request.json();

        if (!data.title || !data.brand || data.price === undefined || data.price === null) {
            return Response.json({ error: "title, brand, and price are required" }, { status: 400 });
        }

        const category = data.category || "laptop";
        if (!ALLOWED_CATEGORIES.has(category)) {
            return Response.json({ error: `Invalid category: ${category}` }, { status: 400 });
        }

        const galleryData =
            data.media_url !== undefined && typeof data.media_url === "object"
                ? JSON.stringify(data.media_url)
                : (data.media_url ?? null);

        const specsJson = normalizeSpecsJson(data.specs_json ?? data.specs);
        const warrantyType = data.warranty_type ?? data.warranty ?? null;
        const warranty = data.warranty ?? data.warranty_type ?? null;
        const stockStatus = data.stock_status || "In Stock";
        const isFeaturedGadget = data.is_featured_gadget ? 1 : 0;
        const codAvailable = data.cod_available === false || data.cod_available === 0 ? 0 : 1;
        const deliveryWindow = data.delivery_window || "2-4 working days";
        const originalPrice =
            data.original_price === "" || data.original_price === undefined ? null : Number(data.original_price);

        const result = await env.DB.prepare(`
            INSERT INTO products (
                title, brand, price, original_price, cpu, cpu_cores, gpu, vram, ram, ram_type,
                storage, storage_type, display_spec, resolution, refresh_rate, panel_type,
                wifi, ports, webcam, keyboard, security, os, battery_health, weight, material,
                condition, warranty, warranty_type, category, sub_category, screen_size,
                stock_status, specs_json, is_featured_gadget, cod_available, delivery_window,
                media_url, media_type, description
            ) VALUES (
                ?, ?, ?, ?, ?, ?, ?, ?, ?, ?,
                ?, ?, ?, ?, ?, ?,
                ?, ?, ?, ?, ?, ?, ?, ?, ?,
                ?, ?, ?, ?, ?, ?,
                ?, ?, ?, ?, ?,
                ?, ?, ?
            )
        `)
            .bind(
                data.title,
                data.brand,
                Number(data.price),
                originalPrice,
                data.cpu ?? null,
                data.cpu_cores ?? null,
                data.gpu ?? null,
                data.vram ?? null,
                data.ram ?? null,
                data.ram_type ?? null,
                data.storage ?? null,
                data.storage_type ?? null,
                data.display_spec ?? null,
                data.resolution ?? null,
                data.refresh_rate ?? null,
                data.panel_type ?? null,
                data.wifi ?? null,
                data.ports ?? null,
                data.webcam ?? null,
                data.keyboard ?? null,
                data.security ?? null,
                data.os ?? null,
                data.battery_health ?? null,
                data.weight ?? null,
                data.material ?? null,
                data.condition ?? "Brand New",
                warranty,
                warrantyType,
                category,
                data.sub_category ?? null,
                data.screen_size ?? null,
                stockStatus,
                specsJson,
                isFeaturedGadget,
                codAvailable,
                deliveryWindow,
                galleryData,
                data.media_type || "gallery",
                data.description ?? null
            )
            .run();

        return Response.json(
            { message: "Product added successfully", id: result.meta?.last_row_id ?? null },
            { status: 201 }
        );
    } catch (err) {
        return Response.json({ error: "Server error adding product: " + err.message }, { status: 500 });
    }
}