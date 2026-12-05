CREATE TABLE IF NOT EXISTS tables (
    table_number INT PRIMARY KEY,
    capacity INT NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'available'
        CHECK (status IN ('available', 'occupied', 'reserved'))
);

CREATE TABLE IF NOT EXISTS menu_items (
    item_id SERIAL PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    price NUMERIC(8, 2) NOT NULL,
    is_available BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS orders (
    order_id SERIAL PRIMARY KEY,
    table_number INT NOT NULL REFERENCES tables(table_number),
    order_timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    status VARCHAR(20) NOT NULL DEFAULT 'queued'
        CHECK (status IN ('queued', 'preparing', 'ready', 'served'))
);

CREATE TABLE IF NOT EXISTS order_items (
    order_item_id SERIAL PRIMARY KEY,
    order_id INT NOT NULL REFERENCES orders(order_id) ON DELETE CASCADE,
    item_id INT NOT NULL REFERENCES menu_items(item_id),
    quantity INT NOT NULL CHECK (quantity > 0),
    special_requests TEXT
);

-- Seed initial data (idempotent for clean restarts)
INSERT INTO tables (table_number, capacity, status) VALUES
    (1, 2, 'occupied'),
    (2, 4, 'occupied'),
    (3, 4, 'available'),
    (4, 6, 'occupied'),
    (5, 2, 'available')
ON CONFLICT (table_number) DO NOTHING;

INSERT INTO menu_items (item_id, name, price, is_available) VALUES
    (1, 'Truffle Smash Burger', 16.50, TRUE),
    (2, 'Crispy Calamari', 12.00, TRUE),
    (3, 'Grilled Salmon Bowl', 21.00, TRUE),
    (4, 'Margherita Flatbread', 14.50, TRUE),
    (5, 'Garlic Parmesan Fries', 7.50, TRUE),
    (6, 'Seasonal Lobster Risotto (86d)', 28.00, FALSE)
ON CONFLICT (item_id) DO NOTHING;

SELECT setval('menu_items_item_id_seq', (SELECT MAX(item_id) FROM menu_items));
