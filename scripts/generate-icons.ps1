# Gera os ícones do app e do PWA a partir de branding/icon.png.
# Uso (Windows): powershell -ExecutionPolicy Bypass -File scripts/generate-icons.ps1
#
# - "any" (pwa-*, favicon, logo do app): o quadrado arredondado recortado, com a borda
#   limpa por uma máscara antisserrilhada (a arte original tem respingos fora do contorno).
# - maskable e apple-touch: miolo do quadrado, de ponta a ponta, sem transparência
#   (Android e iOS aplicam a própria máscara).

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$source = Join-Path $root "branding/icon.png"
$public = Join-Path $root "public"

Add-Type -AssemblyName System.Drawing
Add-Type -ReferencedAssemblies System.Drawing -TypeDefinition @"
using System;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;

public static class IconGen {
  static Bitmap Resize(Bitmap src, Rectangle crop, int size) {
    var dst = new Bitmap(size, size, PixelFormat.Format32bppArgb);
    using (var g = Graphics.FromImage(dst))
    using (var attrs = new ImageAttributes()) {
      g.CompositingMode = CompositingMode.SourceCopy;
      g.CompositingQuality = CompositingQuality.HighQuality;
      g.InterpolationMode = InterpolationMode.HighQualityBicubic;
      g.PixelOffsetMode = PixelOffsetMode.HighQuality;
      g.SmoothingMode = SmoothingMode.HighQuality;
      attrs.SetWrapMode(WrapMode.TileFlipXY);
      g.DrawImage(src, new Rectangle(0, 0, size, size),
        crop.X, crop.Y, crop.Width, crop.Height, GraphicsUnit.Pixel, attrs);
    }
    return dst;
  }

  // Cobertura (0..1) de um quadrado arredondado, com supersampling 4x4.
  static double Coverage(int px, int py, double inset, double size, double radius) {
    int hits = 0;
    for (int sy = 0; sy < 4; sy++)
      for (int sx = 0; sx < 4; sx++) {
        double x = px + (sx + 0.5) / 4.0, y = py + (sy + 0.5) / 4.0;
        double lo = inset + radius, hi = size - inset - radius;
        double dx = x < lo ? lo - x : (x > hi ? x - hi : 0);
        double dy = y < lo ? lo - y : (y > hi ? y - hi : 0);
        if (x >= inset && x <= size - inset && y >= inset && y <= size - inset
            && dx * dx + dy * dy <= radius * radius) hits++;
      }
    return hits / 16.0;
  }

  public static void Rounded(string srcPath, Rectangle crop, int size, double radiusRatio, string outPath) {
    using (var src = new Bitmap(srcPath))
    using (var dst = Resize(src, crop, size)) {
      double inset = size * 0.004, radius = size * radiusRatio;
      for (int y = 0; y < size; y++)
        for (int x = 0; x < size; x++) {
          var c = dst.GetPixel(x, y);
          int a = (int)Math.Round(c.A * Coverage(x, y, inset, size, radius));
          dst.SetPixel(x, y, Color.FromArgb(a, c.R, c.G, c.B));
        }
      dst.Save(outPath, ImageFormat.Png);
    }
  }

  public static void FullBleed(string srcPath, Rectangle crop, int size, string outPath) {
    using (var src = new Bitmap(srcPath))
    using (var dst = Resize(src, crop, size)) {
      for (int y = 0; y < size; y++)
        for (int x = 0; x < size; x++) {
          var c = dst.GetPixel(x, y);
          dst.SetPixel(x, y, Color.FromArgb(255, c.R, c.G, c.B));
        }
      dst.Save(outPath, ImageFormat.Png);
    }
  }
}
"@

# Quadrado arredondado da arte (medido em branding/icon.png, 1254x1254).
$outer = New-Object System.Drawing.Rectangle 77, 66, 1099, 1099
# Miolo sem os cantos transparentes (recuo maior que o raio * (1 - 1/sqrt 2)).
$inner = New-Object System.Drawing.Rectangle 161, 150, 931, 931
$radius = 0.25

[IconGen]::Rounded($source, $outer, 512, $radius, (Join-Path $public "pwa-512x512.png"))
[IconGen]::Rounded($source, $outer, 192, $radius, (Join-Path $public "pwa-192x192.png"))
[IconGen]::Rounded($source, $outer, 64, $radius, (Join-Path $public "favicon.png"))
[IconGen]::FullBleed($source, $inner, 512, (Join-Path $public "maskable-512x512.png"))
[IconGen]::FullBleed($source, $inner, 180, (Join-Path $public "apple-touch-icon.png"))

Get-ChildItem $public -Filter *.png | Select-Object Name, Length
