import os
import math
from PIL import Image, ImageDraw, ImageFilter

def create_multivercel_logo(size=512):
    # Tạo hình ảnh RGBA
    img = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)

    # 1. Nền bo góc Dark Slate / Cyberpunk
    bg_margin = int(size * 0.05)
    corner_radius = int(size * 0.22)
    bg_box = [bg_margin, bg_margin, size - bg_margin, size - bg_margin]
    
    # Vẽ nền bo góc màu đen than sâu
    draw.rounded_rectangle(bg_box, radius=corner_radius, fill=(12, 12, 16, 255), outline=(39, 39, 45, 255), width=int(size * 0.015))

    # 2. Vòng hào quang sáng phía sau (Glow effect)
    glow = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    glow_draw = ImageDraw.Draw(glow)
    center_x = size / 2
    center_y = size * 0.52
    glow_radius = int(size * 0.35)
    
    glow_draw.ellipse(
        [center_x - glow_radius, center_y - glow_radius, center_x + glow_radius, center_y + glow_radius],
        fill=(0, 180, 255, 60)
    )
    glow = glow.filter(ImageFilter.GaussianBlur(radius=int(size * 0.08)))
    img = Image.alpha_composite(img, glow)
    draw = ImageDraw.Draw(img)

    # 3. Biểu tượng Vercel Prism Triangle đa tầng (Gradient xanh neon & tím cyan)
    top_pt = (center_x, size * 0.26)
    left_pt = (size * 0.22, size * 0.72)
    right_pt = (size * 0.78, size * 0.72)
    inner_center = (center_x, size * 0.56)

    # Cánh trái (Cyan / Sky Blue)
    draw.polygon([top_pt, left_pt, inner_center], fill=(0, 212, 255, 255))

    # Cánh phải (Neon Blue / Electric Indigo)
    draw.polygon([top_pt, right_pt, inner_center], fill=(59, 130, 246, 255))

    # Đáy (Deep Purple / Cyber Blue)
    draw.polygon([left_pt, right_pt, inner_center], fill=(29, 78, 216, 255))

    # 4. Các điểm nút kết nối Đa Tài Khoản & Tên Miền (Multi-Account Nodes)
    nodes = [
        top_pt,
        left_pt,
        right_pt,
        inner_center,
        (size * 0.36, size * 0.49),
        (size * 0.64, size * 0.49),
        (center_x, size * 0.72)
    ]

    # Vẽ các đường liên kết mạng lưới (Network connections)
    for p1 in nodes:
        for p2 in nodes:
            if p1 != p2:
                dist = math.hypot(p1[0] - p2[0], p1[1] - p2[1])
                if dist < size * 0.35:
                    draw.line([p1, p2], fill=(255, 255, 255, 80), width=int(size * 0.008))

    # Vẽ các điểm nút phát sáng (Glowing Dots)
    dot_radius = int(size * 0.024)
    for pt in nodes:
        draw.ellipse(
            [pt[0] - dot_radius, pt[1] - dot_radius, pt[0] + dot_radius, pt[1] + dot_radius],
            fill=(255, 255, 255, 255),
            outline=(0, 220, 255, 255),
            width=int(size * 0.006)
        )

    # Đỉnh phát sáng đặc biệt (Top Apex)
    apex_r = int(size * 0.032)
    draw.ellipse(
        [top_pt[0] - apex_r, top_pt[1] - apex_r, top_pt[0] + apex_r, top_pt[1] + apex_r],
        fill=(255, 255, 255, 255),
        outline=(59, 130, 246, 255),
        width=int(size * 0.008)
    )

    return img

def main():
    base_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    print("Generating MultiVercel icons in:", base_dir)

    # 1. 512x512 Master Logo
    img_512 = create_multivercel_logo(512)
    img_512.save(os.path.join(base_dir, 'icon-512.png'))
    img_512.save(os.path.join(base_dir, 'icon.png'))
    print("✓ Created icon.png and icon-512.png")

    # 2. 192x192 Web Logo
    img_192 = img_512.resize((192, 192), Image.Resampling.LANCZOS)
    img_192.save(os.path.join(base_dir, 'icon-192.png'))
    print("✓ Created icon-192.png")

    # 3. Android Mipmap Icons
    mipmap_sizes = {
        'mipmap-mdpi': 48,
        'mipmap-hdpi': 72,
        'mipmap-xhdpi': 96,
        'mipmap-xxhdpi': 144,
        'mipmap-xxxhdpi': 192,
    }

    res_dir = os.path.join(base_dir, 'android', 'app', 'src', 'main', 'res')
    for folder, dim in mipmap_sizes.items():
        target_folder = os.path.join(res_dir, folder)
        os.makedirs(target_folder, exist_ok=True)
        
        resized = img_512.resize((dim, dim), Image.Resampling.LANCZOS)
        resized.save(os.path.join(target_folder, 'ic_launcher.png'))
        resized.save(os.path.join(target_folder, 'ic_launcher_round.png'))
        resized.save(os.path.join(target_folder, 'ic_launcher_foreground.png'))
        print(f"✓ Created {folder} ({dim}x{dim})")

    print("All MultiVercel logos generated successfully!")

if __name__ == '__main__':
    main()
