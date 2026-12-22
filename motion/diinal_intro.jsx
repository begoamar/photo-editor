/*
  DIINAL intro - 1080x1920, 30 fps, 8 s
  After Effects: File > Scripts > Run Script File...
  Creates a new comp; existing comps are not changed.
  Controls: layer "CONTROLS" (colours, aperture size, rotor speed).
*/
(function () {
    var W = 1080, H = 1920, FPS = 30, DUR = 8;
    var CX = 540, CY = 875;           // logo centre
    var R = 262;                      // blade outer radius
    var NAVY = [0.13, 0.24, 0.38], DARK = [0.06, 0.12, 0.22];
    var SILVER = [0.66, 0.71, 0.75], WHITE = [0.96, 0.97, 0.98];
    var FONT_BOLD = "Arial-BoldMT", FONT_REG = "ArialMT";

    app.beginUndoGroup("DIINAL intro");
    try {
        if (!app.project) app.newProject();
        var photo = File.openDialog("Optional: aerial photo for the background (Cancel = generated map)");
        var comp = app.project.items.addComp("DIINAL_intro", W, H, 1, DUR, FPS);
        comp.bgColor = [0.8, 0.83, 0.85];

        // ---------- helpers ----------
        function ease(prop) {
            var t = prop.propertyValueType, n = 1;
            if (t === PropertyValueType.TwoD) n = 2;
            if (t === PropertyValueType.ThreeD) n = 3;
            for (var k = 1; k <= prop.numKeys; k++) {
                var a = [];
                for (var i = 0; i < n; i++) a.push(new KeyframeEase(0, 75));
                prop.setTemporalEaseAtKey(k, a, a);
            }
        }
        function keys(prop, times, values) {
            for (var i = 0; i < times.length; i++) prop.setValueAtTime(times[i], values[i]);
            ease(prop);
        }
        function tr(layer, name) {
            return layer.property("ADBE Transform Group").property("ADBE " + name);
        }
        function fx(layer, match, name) {
            var e = layer.property("ADBE Effect Parade").addProperty(match);
            if (name) e.name = name;
            return e;
        }
        function shapeLayer(name, x, y) {
            var l = comp.layers.addShape();
            l.name = name;
            tr(l, "Position").setValue([x, y]);
            return l;
        }
        function group(layer, name) {
            var g = layer.property("ADBE Root Vectors Group").addProperty("ADBE Vector Group");
            g.name = name;
            return g.property("ADBE Vectors Group");
        }
        function rect(c, size, pos, round) {
            var s = c.addProperty("ADBE Vector Shape - Rect");
            s.property("ADBE Vector Rect Size").setValue(size);
            s.property("ADBE Vector Rect Position").setValue(pos);
            s.property("ADBE Vector Rect Roundness").setValue(round);
        }
        function ellipse(c, size, pos) {
            var s = c.addProperty("ADBE Vector Shape - Ellipse");
            s.property("ADBE Vector Ellipse Size").setValue(size);
            s.property("ADBE Vector Ellipse Position").setValue(pos);
        }
        function path(c, verts, closed) {
            var s = new Shape();
            s.vertices = verts;
            s.closed = closed;
            var p = c.addProperty("ADBE Vector Shape - Group");
            p.property("ADBE Vector Shape").setValue(s);
        }
        function colourExpr(name) {
            return 'thisComp.layer("CONTROLS").effect("' + name + '")("ADBE Color Control-0001")';
        }
        function fill(c, colour, link) {
            var f = c.addProperty("ADBE Vector Graphic - Fill");
            var p = f.property("ADBE Vector Fill Color");
            p.setValue(colour);
            if (link) p.expression = colourExpr(link);
        }
        function stroke(c, colour, width, link) {
            var s = c.addProperty("ADBE Vector Graphic - Stroke");
            var p = s.property("ADBE Vector Stroke Color");
            p.setValue(colour);
            if (link) p.expression = colourExpr(link);
            s.property("ADBE Vector Stroke Width").setValue(width);
            s.property("ADBE Vector Stroke Line Cap").setValue(2);
        }
        function ramp(layer, from, c1, to, c2, link1, link2) {
            var e = fx(layer, "ADBE Ramp");
            e.property("ADBE Ramp-0001").expression = "fromComp([" + from + "])";
            e.property("ADBE Ramp-0002").setValue(c1);
            e.property("ADBE Ramp-0003").expression = "fromComp([" + to + "])";
            e.property("ADBE Ramp-0004").setValue(c2);
            if (link1) e.property("ADBE Ramp-0002").expression = link1;
            if (link2) e.property("ADBE Ramp-0004").expression = link2;
        }
        function shadow(layer, distance, softness) {
            var e = fx(layer, "ADBE Drop Shadow");
            var o = e.property("ADBE Drop Shadow-0002");
            o.setValue(o.maxValue > 100 ? 100 : 40);
            e.property("ADBE Drop Shadow-0003").setValue(135);
            e.property("ADBE Drop Shadow-0004").setValue(distance);
            e.property("ADBE Drop Shadow-0005").setValue(softness);
        }

        // ---------- controls ----------
        var ctrl = comp.layers.addNull();
        ctrl.name = "CONTROLS";
        ctrl.enabled = false;
        function colourControl(name, v) {
            fx(ctrl, "ADBE Color Control", name).property("ADBE Color Control-0001").setValue(v);
        }
        function sliderControl(name, v) {
            fx(ctrl, "ADBE Slider Control", name).property("ADBE Slider Control-0001").setValue(v);
        }
        colourControl("Navy", NAVY);
        colourControl("Dark navy", DARK);
        colourControl("Silver", SILVER);
        sliderControl("Aperture size", 0);
        sliderControl("Rotor speed", 7.3);
        keys(ctrl.property("ADBE Effect Parade").property("Aperture size").property("ADBE Slider Control-0001"),
            [0.5, 1.9, 2.2], [0, 196, 182]);

        // ---------- background ----------
        var bg = comp.layers.addSolid([0.8, 0.83, 0.85], "BG base", W, H, 1);
        ramp(bg, [CX, CY], [0.93, 0.94, 0.95], [CX, H + 200], [0.36, 0.45, 0.5]);
        bg.property("ADBE Effect Parade").property(1).property("ADBE Ramp-0005").setValue(2);

        var map;
        if (photo) {
            map = comp.layers.add(app.project.importFile(new ImportOptions(photo)));
            map.name = "BG photo";
            var cover = Math.max(W / map.width, H / map.height) * 100;
            keys(tr(map, "Scale"), [0, DUR], [[cover * 1.08, cover * 1.08], [cover * 1.18, cover * 1.18]]);
            tr(map, "Opacity").setValue(45);
            fx(map, "ADBE Tint").property("ADBE Tint-0003").setValue(70);
        } else {
            map = shapeLayer("BG map", W / 2, H / 2);
            var seed = 7;
            function rnd() { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; }
            var blocks = group(map, "Blocks");
            for (var b = 0; b < 140; b++) {
                rect(blocks, [20 + rnd() * 90, 14 + rnd() * 40],
                    [(rnd() - 0.5) * W * 1.3, (rnd() - 0.5) * H * 1.3], 3);
            }
            fill(blocks, [1, 1, 1]);
            var roads = group(map, "Roads");
            path(roads, [[-700, -620], [-160, -520], [120, -640], [700, -430]], false);
            path(roads, [[-700, 380], [-220, 460], [200, 760], [640, 1080]], false);
            path(roads, [[380, -1080], [140, -640], [220, -200], [700, 120]], false);
            path(roads, [[-600, 1000], [-260, 620], [-420, 40], [-700, -200]], false);
            stroke(roads, [1, 1, 1], 9);
            tr(map, "Rotate Z").setValue(-12);
            tr(map, "Opacity").setValue(40);
            keys(tr(map, "Scale"), [0, DUR], [[100, 100], [112, 112]]);
        }
        keys(tr(map, "Position"), [0, DUR], [[W / 2 - 20, H / 2 + 30], [W / 2 + 20, H / 2 - 30]]);
        fx(map, "ADBE Gaussian Blur 2").property("ADBE Gaussian Blur 2-0001").setValue(5);

        var glow = shapeLayer("BG glow", CX, CY);
        var gg = group(glow, "Glow");
        ellipse(gg, [760, 900], [0, 0]);
        fill(gg, [1, 1, 1]);
        fx(glow, "ADBE Gaussian Blur 2").property("ADBE Gaussian Blur 2-0001").setValue(280);
        tr(glow, "Opacity").setValue(75);

        // ---------- logo: disc, blades, ring ----------
        function popIn(layer) {
            // never scale to 0: fromComp() in the gradient expressions fails on a zero-size layer
            keys(tr(layer, "Scale"), [0.2, 1.0, 1.25], [[5, 5], [106, 106], [100, 100]]);
            keys(tr(layer, "Opacity"), [0.2, 0.5], [0, 100]);
        }

        var disc = shapeLayer("Lens disc", CX, CY);
        var dg = group(disc, "Disc");
        ellipse(dg, [R * 2 + 8, R * 2 + 8], [0, 0]);
        fill(dg, WHITE);
        shadow(disc, 26, 55);
        popIn(disc);

        var blades = shapeLayer("Shutter blades", CX, CY);
        var N = 6;
        for (var i = 0; i < N; i++) {
            var bl = group(blades, "Blade " + (i + 1));
            path(bl, [[0, 0], [R, 0], [0, R]], true);
            fill(bl, NAVY, "Navy");
            stroke(bl, SILVER, 9, "Silver");
        }
        var bladeExpr = [
            'var R = ' + R + ', N = ' + N + ';',
            'var r = Math.max(0.5, Math.min(R - 20, thisComp.layer("CONTROLS").effect("Aperture size")("ADBE Slider Control-0001")));',
            'var step = 2 * Math.PI / N;',
            'function V(n) { return [r * Math.cos(n * step - 1.9), r * Math.sin(n * step - 1.9)]; }',
            'function E(n) {',
            '  var a = V(n), p = V(n - 1);',
            '  var dx = a[0] - p[0], dy = a[1] - p[1], len = Math.sqrt(dx * dx + dy * dy);',
            '  dx /= len; dy /= len;',
            '  var d = a[0] * dx + a[1] * dy;',
            '  var t = -d + Math.sqrt(d * d - r * r + R * R);',
            '  return [a[0] + dx * t, a[1] + dy * t];',
            '}',
            'var e0 = E(I), e1 = E(I + 1);',
            'var a0 = Math.atan2(e0[1], e0[0]), a1 = Math.atan2(e1[1], e1[0]);',
            'var da = a1 - a0; if (da < 0) da += 2 * Math.PI;',
            'var k = 4 / 3 * Math.tan(da / 4) * R;',
            'createPath([V(I), e0, e1, V(I + 1)],',
            '  [[0, 0], [0, 0], [k * Math.sin(a1), -k * Math.cos(a1)], [0, 0]],',
            '  [[0, 0], [-k * Math.sin(a0), k * Math.cos(a0)], [0, 0], [0, 0]], true);'
        ].join("\n");
        for (var j = 0; j < N; j++) {
            blades.property("ADBE Root Vectors Group").property(j + 1)
                .property("ADBE Vectors Group").property(1)
                .property("ADBE Vector Shape").expression = bladeExpr.replace(/\bI\b/g, String(j));
        }
        ramp(blades, [CX + 120, CY - 220], [0.36, 0.52, 0.66], [CX - 120, CY + 260], DARK,
            null, colourExpr("Dark navy"));
        popIn(blades);
        keys(tr(blades, "Rotate Z"), [0.2, 2.2], [-150, 0]);

        var ring = shapeLayer("Silver ring", CX, CY);
        var rg = group(ring, "Ring");
        ellipse(rg, [R * 2 + 14, R * 2 + 14], [0, 0]);
        stroke(rg, SILVER, 20, "Silver");
        var trim = rg.addProperty("ADBE Vector Filter - Trim");
        keys(trim.property("ADBE Vector Trim End"), [0.2, 1.5], [0, 100]);
        ramp(ring, [CX - 200, CY - 250], [0.92, 0.94, 0.96], [CX + 200, CY + 250], [0.3, 0.35, 0.4]);

        // ---------- drone ----------
        var drone = comp.layers.addNull();
        drone.name = "Drone (move me)";
        tr(drone, "Position").setValue([CX, CY]);
        function attach(layer) { layer.parent = drone; }

        var body = shapeLayer("Drone body", CX, CY);
        var arms = group(body, "Arms");
        path(arms, [[-116, -18], [-55, -14], [0, -16], [55, -14], [116, -18]], false);
        path(arms, [[-116, -18], [-116, -38]], false);
        path(arms, [[116, -18], [116, -38]], false);
        stroke(arms, NAVY, 11, "Navy");
        var hull = group(body, "Hull");
        rect(hull, [98, 36], [0, -14], 17);
        rect(hull, [20, 26], [0, 12], 3);
        rect(hull, [58, 46], [0, 40], 9);
        fill(hull, NAVY, "Navy");
        var legs = group(body, "Legs");
        path(legs, [[-28, -4], [-50, 12], [-52, 70]], false);
        path(legs, [[28, -4], [50, 12], [52, 70]], false);
        stroke(legs, NAVY, 8, "Navy");
        // groups added later render underneath, so the lens needs its own layer
        attach(body);

        var lens = shapeLayer("Drone camera lens", CX, CY + 40);
        var dot = group(lens, "Pupil");
        ellipse(dot, [13, 13], [0, 0]);
        fill(dot, NAVY, "Navy");
        var iris = group(lens, "Iris");
        ellipse(iris, [27, 27], [0, 0]);
        fill(iris, WHITE);
        attach(lens);

        var rotors = [[-116, "Rotor L"], [116, "Rotor R"]];
        for (var q = 0; q < 2; q++) {
            var rot = shapeLayer(rotors[q][1], CX + rotors[q][0], CY - 39);
            var rb = group(rot, "Blades");
            ellipse(rb, [48, 9], [-23, 0]);
            ellipse(rb, [48, 9], [23, 0]);
            ellipse(rb, [14, 14], [0, 0]);
            fill(rb, NAVY, "Navy");
            tr(rot, "Scale").expression =
                'var s = thisComp.layer("CONTROLS").effect("Rotor speed")("ADBE Slider Control-0001");\n' +
                '[value[0] * (0.3 + 0.7 * Math.abs(Math.cos(time * s * Math.PI + ' + q + '))), value[1]]';
            attach(rot);
        }

        keys(tr(drone, "Position"), [1.3, 2.5, 2.9], [[CX + 520, CY - 420], [CX - 12, CY + 8], [CX, CY]]);
        keys(tr(drone, "Scale"), [1.3, 2.5], [[45, 45], [100, 100]]);
        keys(tr(drone, "Rotate Z"), [1.3, 2.2, 2.9], [-16, 7, 0]);
        // gentle hover, fades in after landing
        tr(drone, "Position").expression =
            'value + [0, Math.sin((time - 2.9) * Math.PI) * 5 * linear(time, 2.9, 3.5, 0, 1)]';
        for (var n = 1; n <= comp.numLayers; n++) {
            var l = comp.layer(n);
            if (l.parent && l.parent.name === drone.name) keys(tr(l, "Opacity"), [1.3, 1.5], [0, 100]);
        }

        // ---------- typography ----------
        function textLayer(name, str, font, size, tracking, y) {
            var l = comp.layers.addText(str);
            l.name = name;
            var src = l.property("ADBE Text Properties").property("ADBE Text Document");
            var d = src.value;
            d.resetCharStyle();
            d.font = font;
            d.fontSize = size;
            d.tracking = tracking;
            d.applyFill = true;
            d.fillColor = NAVY;
            d.applyStroke = false;
            d.justification = ParagraphJustification.CENTER_JUSTIFY;
            src.setValue(d);
            tr(l, "Position").setValue([CX, y]);
            return l;
        }
        function animator(layer, name, prop, value) {
            var all = layer.property("ADBE Text Properties").property("ADBE Text Animators");
            var index = all.addProperty("ADBE Text Animator").propertyIndex;
            all.property(index).name = name;
            all.property(index).property("ADBE Text Animator Properties").addProperty(prop).setValue(value);
            all.property(index).property("ADBE Text Selectors").addProperty("ADBE Text Selector");
            return all.property(index);
        }
        function start(an) {
            return an.property("ADBE Text Selectors").property(1).property("ADBE Text Percent Start");
        }

        var title = textLayer("TITLE - DIINAL", "DIINAL", FONT_BOLD, 128, 90, 1318);
        keys(start(animator(title, "Fade per letter", "ADBE Text Opacity", 0)), [2.6, 3.8], [0, 100]);
        keys(start(animator(title, "Rise per letter", "ADBE Text Position 3D", [0, 70, 0])), [2.6, 3.8], [0, 100]);
        ramp(title, [CX, 1225], NAVY, [CX, 1318], DARK, colourExpr("Navy"), colourExpr("Dark navy"));

        var tag = textLayer("TAGLINE", "PHOTOGRAPHY & VIDEOGRAPHY", FONT_REG, 28, 110, 1388);
        // tracking starts tight and opens to the value set on the text itself
        var tight = animator(tag, "Spacing opens", "ADBE Text Tracking Amount", -90);
        keys(tight.property("ADBE Text Animator Properties").property("ADBE Text Tracking Amount"),
            [3.6, 5.0], [-90, 0]);
        keys(tr(tag, "Opacity"), [3.6, 4.5], [0, 100]);
        fx(tag, "ADBE Fill").property("ADBE Fill-0002").expression = colourExpr("Navy");

        // ---------- opening transition ----------
        var flash = comp.layers.addSolid([1, 1, 1], "Fade from white", W, H, 1);
        keys(tr(flash, "Opacity"), [0, 0.6], [100, 0]);
        flash.outPoint = 0.7;

        ctrl.moveToBeginning();
        comp.openInViewer();
    } catch (err) {
        alert("DIINAL script stopped at line " + err.line + ":\n" + err.toString());
    } finally {
        app.endUndoGroup();
    }
})();
