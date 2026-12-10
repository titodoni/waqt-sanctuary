package dev.waqt.app;

import android.graphics.Canvas;
import android.graphics.ColorFilter;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.PixelFormat;
import android.graphics.RectF;
import android.graphics.drawable.Drawable;

/**
 * Canvas-drawn glyphs for the native overlay (no resources needed):
 * the waqt. crescent-clock mark (same geometry as components/brand/BrandMark.tsx, 512-unit
 * space, dial centre 260,258, radius 150) and the small oil lamp used on the Enter Prayer button
 * (48-unit space, same shapes as components/Lamp.tsx).
 */
final class WaqtGlyphs {
    private WaqtGlyphs() {}

    static final class Mark extends Drawable {
        private final Paint fill = new Paint(Paint.ANTI_ALIAS_FLAG);
        private final Paint stroke = new Paint(Paint.ANTI_ALIAS_FLAG);
        private final Path crescent = new Path();
        private final RectF outer = new RectF();
        private final RectF inner = new RectF();
        private final RectF rim = new RectF();

        Mark(int color) {
            fill.setColor(color);
            fill.setStyle(Paint.Style.FILL);
            stroke.setColor(color);
            stroke.setStyle(Paint.Style.STROKE);
            stroke.setStrokeCap(Paint.Cap.ROUND);
        }

        private static double rad(double deg) { return Math.toRadians(deg); }

        @Override
        public void draw(Canvas canvas) {
            android.graphics.Rect b = getBounds();
            if (b.isEmpty()) return;
            final float cx = 260f, cy = 258f, r = 150f, pad = 8f;
            float span = 2f * (r + pad);
            canvas.save();
            canvas.translate(b.left, b.top);
            float s = Math.min(b.width(), b.height()) / span;
            canvas.scale(s, s);
            canvas.translate(-(cx - r - pad), -(cy - r - pad));

            // Crescent: outer arc on the left from the top tip to the bottom tip, then a
            // flatter inner arc back, so the shape is a real crescent.
            float t1x = cx + r * (float) Math.cos(rad(-95)), t1y = cy + r * (float) Math.sin(rad(-95));
            float t2x = cx + r * (float) Math.cos(rad(62)), t2y = cy + r * (float) Math.sin(rad(62));
            outer.set(cx - r, cy - r, cx + r, cy + r);
            crescent.reset();
            // top tip at -95deg, sweep counter-clockwise through the left to +62deg (= -298deg)
            crescent.arcTo(outer, -95f, -203f, true);
            // inner edge: circle of radius 190 whose chord is the same two tips
            float ir = 190f;
            float mx = (t1x + t2x) / 2f, my = (t1y + t2y) / 2f;
            float dx = t2x - t1x, dy = t2y - t1y;
            float chord = (float) Math.hypot(dx, dy);
            float h = (float) Math.sqrt(Math.max(0f, ir * ir - chord * chord / 4f));
            // centre sits on the right of the chord (towards the dial), so the arc bulges left
            float nx = dy / chord, ny = -dx / chord;
            if (nx < 0) { nx = -nx; ny = -ny; }
            float icx = mx + nx * h, icy = my + ny * h;
            inner.set(icx - ir, icy - ir, icx + ir, icy + ir);
            float a2 = (float) Math.toDegrees(Math.atan2(t2y - icy, t2x - icx));
            float a1 = (float) Math.toDegrees(Math.atan2(t1y - icy, t1x - icx));
            float sweep = a1 - a2;
            while (sweep < 0) sweep += 360f;
            crescent.arcTo(inner, a2, sweep >= 180f ? sweep - 360f : sweep, false);
            crescent.close();
            canvas.drawPath(crescent, fill);

            // Dial rim on the open (right) side and tick marks.
            stroke.setAlpha(217);
            stroke.setStrokeWidth(4f);
            rim.set(cx - r, cy - r, cx + r, cy + r);
            canvas.drawArc(rim, -90f, 152f, false, stroke);
            for (int i = 0; i <= 30; i++) {
                double deg = -90 + i * 5;
                boolean major = i % 5 == 0;
                float r0 = major ? r - 26f : r - 14f, r1 = r - 4f;
                stroke.setStrokeWidth(major ? 6f : 4f);
                stroke.setAlpha(major ? 255 : 190);
                canvas.drawLine(cx + r0 * (float) Math.cos(rad(deg)), cy + r0 * (float) Math.sin(rad(deg)),
                        cx + r1 * (float) Math.cos(rad(deg)), cy + r1 * (float) Math.sin(rad(deg)), stroke);
            }
            canvas.restore();
        }

        @Override public void setAlpha(int alpha) {}
        @Override public void setColorFilter(ColorFilter cf) {}
        @Override public int getOpacity() { return PixelFormat.TRANSLUCENT; }
    }

    /** Small lamp: bowl, wick block and flame, drawn in one colour. */
    static final class Lamp extends Drawable {
        private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
        private final Path bowl = new Path();
        private final Path flame = new Path();
        private final int size;

        Lamp(int color, int sizePx) {
            paint.setColor(color);
            paint.setStrokeJoin(Paint.Join.ROUND);
            this.size = sizePx;
            setBounds(0, 0, sizePx, sizePx);
        }

        @Override
        public void draw(Canvas canvas) {
            android.graphics.Rect b = getBounds();
            canvas.save();
            canvas.translate(b.left, b.top);
            float s = Math.min(b.width(), b.height()) / 48f;
            canvas.scale(s, s);
            paint.setStyle(Paint.Style.FILL);
            bowl.reset();
            bowl.moveTo(9, 29);
            bowl.lineTo(39, 29);
            bowl.quadTo(39, 39, 24, 40);
            bowl.quadTo(9, 39, 9, 29);
            bowl.close();
            canvas.drawPath(bowl, paint);
            canvas.drawRect(19, 25, 29, 29, paint);
            flame.reset();
            flame.moveTo(24, 8);
            flame.cubicTo(29.5f, 14, 30.5f, 19.5f, 24, 25);
            flame.cubicTo(17.5f, 19.5f, 18.5f, 14, 24, 8);
            flame.close();
            canvas.drawPath(flame, paint);
            canvas.restore();
        }

        @Override public int getIntrinsicWidth() { return size; }
        @Override public int getIntrinsicHeight() { return size; }
        @Override public void setAlpha(int alpha) { paint.setAlpha(alpha); }
        @Override public void setColorFilter(ColorFilter cf) { paint.setColorFilter(cf); }
        @Override public int getOpacity() { return PixelFormat.TRANSLUCENT; }
    }
}
