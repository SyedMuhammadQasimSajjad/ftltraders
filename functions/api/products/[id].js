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
    if (specs === undefined) return undefined;
    if (specs === null) return null;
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

export async function onRequestGet({ env, params }) {
    try {
        const id = params.id;
        const product = await env.DB.prepare("SELECT * FROM products WHERE id = ?").bind(id).first();

        if (!product) {
            return Response.json({ error: "Product not found" }, { status: 404 });
        }
        return Response.json(serializeProduct(product));
    } catch (err) {
        return Response.json({ error: "Server error fetching product: " + err.message }, { status: 500 });
    }
}

export async function onRequestPut({ request, env, params }) {
    try {
        const id = params.id;
        const data = await request.json();

        if (data.category !== undefined && !ALLOWED_CATEGORIES.has(data.category)) {
            return Response.json({ error: `Invalid category: ${data.category}` }, { status: 400 });
        }

        const galleryData =
            data.media_url !== undefined
                ? typeof data.media_url === "object"
                    ? JSON.stringify(data.media_url)
                    : data.media_url
                : undefined;

        const specsJson = normalizeSpecsJson(data.specs_json !== undefined ? data.specs_json : data.specs);

        const warrantyValue = data.warranty !== undefined ? data.warranty : data.warranty_type;
        const warrantyTypeValue = data.warranty_type !== undefined ? data.warranty_type : data.warranty;

        const fieldsMapping = {
            title: data.title,
            brand: data.brand,
            price: data.price !== undefined ? Number(data.price) : undefined,
            original_price:
                data.original_price !== undefined
                    ? data.original_price === "" || data.original_price === null
                        ? null
                        : Number(data.original_price)
                    : undefined,
            cpu: data.cpu,
            cpu_cores: data.cpu_cores,
            gpu: data.gpu,
            vram: data.vram,
            ram: data.ram,
            ram_type: data.ram_type,
            storage: data.storage,
            storage_type: data.storage_type,
            display_spec: data.display_spec,
            resolution: data.resolution,
            refresh_rate: data.refresh_rate,
            panel_type: data.panel_type,
            wifi: data.wifi,
            ports: data.ports,
            webcam: data.webcam,
            keyboard: data.keyboard,
            security: data.security,
            os: data.os,
            battery_health: data.battery_health,
            weight: data.weight,
            material: data.material,
            condition: data.condition,
            warranty: warrantyValue,
            warranty_type: warrantyTypeValue,
            category: data.category,
            sub_category: data.sub_category,
            screen_size: data.screen_size,
            stock_status: data.stock_status,
            specs_json: specsJson,
            is_featured_gadget:
                data.is_featured_gadget !== undefined ? (data.is_featured_gadget ? 1 : 0) : undefined,
            cod_available:
                data.cod_available !== undefined
                    ? data.cod_available === false || data.cod_available === 0
                        ? 0
                        : 1
                    : undefined,
            delivery_window: data.delivery_window,
            media_url: galleryData,
            media_type: data.media_type,
            description: data.description,
        };

        const updates = [];
        const values = [];

        for (const [key, value] of Object.entries(fieldsMapping)) {
            if (value !== undefined) {
                updates.push(`${key} = ?`);
                values.push(value);
            }
        }

        if (updates.length === 0) {
            return Response.json({ message: "No fields provided to update" });
        }

        values.push(id);
        const query = `UPDATE products SET ${updates.join(", ")} WHERE id = ?`;

        await env.DB.prepare(query).bind(...values).run();

        return Response.json({ message: "Product updated successfully" });
    } catch (err) {
        return Response.json({ error: "Server error updating product: " + err.message }, { status: 500 });
    }
}

export async function onRequestDelete({ env, params }) {
    try {
        const id = params.id;

        await env.DB.prepare("DELETE FROM products WHERE id = ?").bind(id).run();

        return Response.json({ message: "Product deleted successfully" });
    } catch (err) {
        return Response.json({ error: "Server error deleting product: " + err.message }, { status: 500 });
    }
}