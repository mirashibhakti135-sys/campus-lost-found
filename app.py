import base64
import csv
import io
import os
import sqlite3
from datetime import datetime
from flask import Flask, render_template, request, jsonify, Response

app = Flask(__name__)
app.config['MAX_CONTENT_LENGTH'] = 4 * 1024 * 1024  # 4MB limit

DB_PATH = 'database.db'
ADMIN_PASSWORD = os.environ.get('ADMIN_PASSWORD', 'admin123')


def get_db():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    conn.execute('PRAGMA foreign_keys = ON')
    return conn


def init_db():
    with get_db() as conn:
        conn.execute('''
            CREATE TABLE IF NOT EXISTS items (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                type TEXT NOT NULL,
                title TEXT NOT NULL,
                category TEXT NOT NULL,
                location TEXT NOT NULL,
                date TEXT NOT NULL,
                description TEXT,
                secret_proof TEXT,
                image_path TEXT,
                reporter_name TEXT NOT NULL,
                reporter_contact TEXT NOT NULL,
                status TEXT DEFAULT 'Open',
                created_at TEXT NOT NULL
            )
        ''')
        cols = [row[1] for row in conn.execute('PRAGMA table_info(items)').fetchall()]
        if 'secret_proof' not in cols:
            conn.execute("ALTER TABLE items ADD COLUMN secret_proof TEXT DEFAULT ''")

        conn.execute('''
            CREATE TABLE IF NOT EXISTS claims (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                item_id INTEGER NOT NULL,
                claimant_name TEXT NOT NULL,
                roll_number TEXT NOT NULL,
                contact TEXT NOT NULL,
                proof_description TEXT NOT NULL,
                submitted_at TEXT NOT NULL,
                FOREIGN KEY (item_id) REFERENCES items (id) ON DELETE CASCADE
            )
        ''')

        count = conn.execute('SELECT COUNT(*) FROM items').fetchone()[0]
        if count == 0:
            now = datetime.now().strftime('%Y-%m-%d %H:%M')
            today = datetime.now().strftime('%Y-%m-%d')
            sample_items = [
                (
                    'Found',
                    'College Student ID Card',
                    'ID Cards & Documents',
                    'Central Library - 2nd Floor Reading Hall',
                    today,
                    'Found near the reference desk around 2:30 PM. Name & roll number hidden for security.',
                    'Student Name: Omkar Shinde, Roll No: AM2119, Blue college lanyard attached.',
                    '',
                    'Rohan Kulkarni',
                    '9823011223',
                    'Open',
                    now
                ),
                (
                    'Lost',
                    'Black Boat Airdopes 141 Charging Case',
                    'Electronics',
                    'Main Canteen / Cafeteria',
                    today,
                    'Lost matte black earbuds charging case during lunch break. Reward/thanks if found!',
                    'Has a small white anime sticker on the bottom and left earbud has a tiny scratch.',
                    '',
                    'Sneha Patil',
                    'sneha.patil@college.edu',
                    'Open',
                    now
                ),
                (
                    'Found',
                    'Casio FX-991EX Scientific Calculator',
                    'Electronics',
                    'Computer Lab 3',
                    today,
                    'Scientific calculator left on a desk after the afternoon practical session.',
                    'Left on PC #14; initials "A.J." scratched lightly on the back sliding cover.',
                    '',
                    'Prof. Deshmukh',
                    'Lab 3 Staff Room',
                    'Pending',
                    now
                )
            ]
            conn.executemany('''
                INSERT INTO items (
                    type, title, category, location, date, description, secret_proof,
                    image_path, reporter_name, reporter_contact, status, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ''', sample_items)

            calc_id = conn.execute(
                "SELECT id FROM items WHERE title LIKE '%Casio%'"
            ).fetchone()[0]
            conn.execute('''
                INSERT INTO claims (item_id, claimant_name, roll_number, contact, proof_description, submitted_at)
                VALUES (?, ?, ?, ?, ?, ?)
            ''', (
                calc_id,
                'Aditya Joshi',
                'AM2142',
                '9876543210',
                'I was sitting at PC #14 and my initials "A.J." are scratched on the back cover.',
                now
            ))
        conn.commit()


init_db()


@app.route('/')
def index():
    return render_template('index.html')


@app.route('/api/verify-admin', methods=['POST'])
def verify_admin():
    data = request.get_json(silent=True) or {}
    if data.get('password') == ADMIN_PASSWORD:
        return jsonify({'authenticated': True})
    return jsonify({'authenticated': False, 'error': 'Incorrect admin password'}), 401


@app.route('/api/items', methods=['GET', 'POST'])
def items():
    conn = get_db()
    if request.method == 'POST':
        try:
            file = request.files.get('image')
            image_data_url = ''
            if file and file.filename:
                mime_type = file.mimetype or 'image/jpeg'
                if not mime_type.startswith('image/'):
                    return jsonify({'error': 'Only image files are allowed'}), 400
                encoded = base64.b64encode(file.read()).decode('utf-8')
                image_data_url = f'data:{mime_type};base64,{encoded}'

            conn.execute('''
                INSERT INTO items (
                    type, title, category, location, date, description, secret_proof,
                    image_path, reporter_name, reporter_contact, status, created_at
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Open', ?)
            ''', (
                request.form['type'].strip(),
                request.form['title'].strip(),
                request.form['category'].strip(),
                request.form['location'].strip(),
                request.form['date'].strip(),
                request.form.get('description', '').strip(),
                request.form.get('secret_proof', '').strip(),
                image_data_url,
                request.form['reporter_name'].strip(),
                request.form['reporter_contact'].strip(),
                datetime.now().strftime('%Y-%m-%d %H:%M')
            ))
            conn.commit()
            return jsonify({'message': 'Item posted successfully!'}), 201
        except Exception as e:
            return jsonify({'error': str(e)}), 400

    is_admin_req = request.headers.get('X-Admin-Password') == ADMIN_PASSWORD

    rows = conn.execute('SELECT * FROM items ORDER BY id DESC').fetchall()
    items_list = []
    for row in rows:
        item_dict = dict(row)
        if not is_admin_req:
            item_dict['secret_proof'] = ''
            item_dict['claims'] = []
            if item_dict['type'] == 'Found':
                item_dict['has_hidden_photo'] = bool(item_dict['image_path'])
                item_dict['image_path'] = ''
                item_dict['reporter_contact'] = 'Hidden (Verified via Admin)'
        else:
            item_dict['has_hidden_photo'] = bool(item_dict['image_path'])
            claims = conn.execute(
                'SELECT * FROM claims WHERE item_id = ? ORDER BY id DESC',
                (row['id'],)
            ).fetchall()
            item_dict['claims'] = [dict(c) for c in claims]
        items_list.append(item_dict)
    return jsonify(items_list)


@app.route('/api/items/<int:item_id>', methods=['PUT'])
def edit_item(item_id):
    data = request.get_json(silent=True) or {}
    if data.get('password') != ADMIN_PASSWORD:
        return jsonify({'error': 'Unauthorized'}), 401

    conn = get_db()
    conn.execute('''
        UPDATE items
        SET type = ?, title = ?, category = ?, location = ?, date = ?,
            description = ?, secret_proof = ?, reporter_name = ?,
            reporter_contact = ?, status = ?
        WHERE id = ?
    ''', (
        data['type'].strip(),
        data['title'].strip(),
        data['category'].strip(),
        data['location'].strip(),
        data['date'].strip(),
        data['description'].strip(),
        data['secret_proof'].strip(),
        data['reporter_name'].strip(),
        data['reporter_contact'].strip(),
        data['status'].strip(),
        item_id
    ))
    conn.commit()
    return jsonify({'message': 'Record updated successfully'})


@app.route('/api/claim', methods=['POST'])
def create_claim():
    data = request.get_json(silent=True) or {}
    required = ['item_id', 'claimant_name', 'roll_number', 'contact', 'proof_description']
    if not all(str(data.get(k, '')).strip() for k in required):
        return jsonify({'error': 'All fields are required'}), 400

    conn = get_db()
    item = conn.execute('SELECT status FROM items WHERE id = ?', (data['item_id'],)).fetchone()
    if not item:
        return jsonify({'error': 'Item not found'}), 404
    if item['status'] == 'Claimed':
        return jsonify({'error': 'This item has already been claimed'}), 400

    conn.execute('''
        INSERT INTO claims (item_id, claimant_name, roll_number, contact, proof_description, submitted_at)
        VALUES (?, ?, ?, ?, ?, ?)
    ''', (
        data['item_id'],
        data['claimant_name'].strip(),
        data['roll_number'].strip(),
        data['contact'].strip(),
        data['proof_description'].strip(),
        datetime.now().strftime('%Y-%m-%d %H:%M')
    ))
    conn.execute("UPDATE items SET status = 'Pending' WHERE id = ?", (data['item_id'],))
    conn.commit()
    return jsonify({'message': 'Claim submitted for verification!'}), 201


@app.route('/api/items/<int:item_id>/status', methods=['PATCH'])
def update_status(item_id):
    data = request.get_json(silent=True) or {}
    if data.get('password') != ADMIN_PASSWORD:
        return jsonify({'error': 'Unauthorized'}), 401

    new_status = data.get('status')
    if new_status not in ['Open', 'Pending', 'Claimed']:
        return jsonify({'error': 'Invalid status'}), 400

    conn = get_db()
    conn.execute('UPDATE items SET status = ? WHERE id = ?', (new_status, item_id))
    conn.commit()
    return jsonify({'message': f'Status updated to {new_status}'})


@app.route('/api/items/<int:item_id>', methods=['DELETE'])
def delete_item(item_id):
    data = request.get_json(silent=True) or {}
    if data.get('password') != ADMIN_PASSWORD:
        return jsonify({'error': 'Unauthorized'}), 401

    conn = get_db()
    conn.execute('DELETE FROM claims WHERE item_id = ?', (item_id,))
    conn.execute('DELETE FROM items WHERE id = ?', (item_id,))
    conn.commit()
    return jsonify({'message': 'Item removed'})


@app.route('/api/export-csv', methods=['GET'])
def export_csv():
    if request.args.get('password') != ADMIN_PASSWORD:
        return jsonify({'error': 'Unauthorized'}), 401

    conn = get_db()
    rows = conn.execute('SELECT * FROM items ORDER BY id DESC').fetchall()

    output = io.StringIO()
    writer = csv.writer(output)
    writer.writerow([
        'ID', 'Type', 'Title', 'Category', 'Location', 'Date',
        'Public Description', 'Secret Verification Proof',
        'Reporter Name', 'Reporter Contact', 'Status', 'Created At'
    ])
    for r in rows:
        writer.writerow([
            r['id'], r['type'], r['title'], r['category'], r['location'], r['date'],
            r['description'], r['secret_proof'], r['reporter_name'],
            r['reporter_contact'], r['status'], r['created_at']
        ])

    return Response(
        output.getvalue(),
        mimetype='text/csv',
        headers={'Content-Disposition': 'attachment; filename=campus_lost_found_records.csv'}
    )


if __name__ == '__main__':
    app.run(debug=True)
