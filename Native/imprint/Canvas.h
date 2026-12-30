// D’APRÈS / Imprint · GPL-3.0-or-later.
#pragma once
#include <juce_graphics/juce_graphics.h>
#include "../host/qjs/quickjs.h"
#include <algorithm>
#include <array>
#include <cmath>
#include <cstring>
#include <cstdlib>
#include <new>
#include <vector>

namespace dapres {

// A deliberately small drawing interface, confined to the editor. The
// graph, including its coordinate transform, belongs to the caller.
// Paths may outlive a frame (the drum map retains its contour lines).
class Canvas final {
    using Pen = juce::PathStrokeType;
    struct Shape {
        juce::Path path;
        bool started = false;
        void clear() { path.clear(); started = false; }
        void move(float x, float y) { path.startNewSubPath(x, y); started = true; }
        void line(float x, float y) {
            if (started) path.lineTo(x, y);
            else move(x, y);
        }
    };
    struct Brush {
        juce::Colour stroke{0xff000000}, fill{0xff000000};
        float alpha = 1.f, width = 1.f, height = 10.f;
        float dashes[2]{};
        Pen::JointStyle join = Pen::mitered;
        Pen::EndCapStyle cap = Pen::butt;
        int align = 0;
        bool bold = false, middle = false;
    };
    juce::Graphics* g = nullptr;
    Brush brush;
    Shape current;
    std::array<Brush, 16> saved;
    unsigned depth = 0;

    enum Action {
        moveTo, lineTo, quadratic, cubic, close, rectangle, arc, ellipse,
        beginPath, stroke, fill, clip, save, restore, fillRect, fillText, dash,
        strokeStyle, fillStyle, lineWidth, globalAlpha, lineJoin, lineCap,
        font, textAlign, textBaseline
    };
    static JSClassID pathClass() {
        static const JSClassID id = [] {
            JSClassID value = 0;
            return JS_NewClassID(&value);
        }();
        return id;
    }
    static void finalize(JSRuntime*, JSValue value) {
        delete static_cast<Shape*>(JS_GetOpaque(value, pathClass()));
    }
    static JSValue construct(JSContext* cx, JSValueConst, int, JSValueConst*) {
        JSValue obj = JS_NewObjectClass(cx, (int)pathClass());
        if (!JS_IsException(obj)) {
            auto* shape = new (std::nothrow) Shape();
            if (!shape) { JS_FreeValue(cx, obj); return JS_ThrowOutOfMemory(cx); }
            JS_SetOpaque(obj, shape);
        }
        return obj;
    }
    static float scalar(JSValueConst v) noexcept {
        if (JS_VALUE_GET_TAG(v) == JS_TAG_INT) return float(JS_VALUE_GET_INT(v));
        if (!JS_IsNumber(v)) return 0.f;
        const float x = float(JS_VALUE_GET_FLOAT64(v));
        return std::isfinite(x) ? x : 0.f;
    }
    void pop() {
        if (!depth) return;
        g->restoreState();
        brush = saved[--depth];
    }
    void colour(juce::Colour color) {
        g->setColour(color.withMultipliedAlpha(brush.alpha));
    }
    void paint(Action op, const Shape& shape) {
        const auto& path = shape.path;
        if (op == clip) { g->reduceClipRegion(path); return; }
        if (op == fill) {
            colour(brush.fill);
            g->fillPath(path);
            return;
        }
        colour(brush.stroke);
        Pen pen(brush.width, brush.join, brush.cap);
        if (brush.dashes[0] > 0 && brush.dashes[1] > 0) {
            juce::Path outline;
            pen.createDashedStroke(outline, path, brush.dashes, 2);
            g->fillPath(outline);
        } else g->strokePath(path, pen);
    }
    void attribute(Action op, const char* str) {
        switch (op) {
            case strokeStyle: case fillStyle: {
                // The four plate inks are six-digit sRGB values.
                if (*str == '#' && std::strlen(str) == 7) {
                    auto rgb = (juce::uint32) std::strtoul(str + 1, nullptr, 16);
                    (op == strokeStyle ? brush.stroke : brush.fill) = juce::Colour(rgb | 0xff000000u);
                }
                break;
            }
            case lineJoin:
                brush.join = *str == 'r' ? Pen::curved : *str == 'b' ? Pen::beveled : Pen::mitered;
                break;
            case lineCap:
                brush.cap = *str == 'r' ? Pen::rounded : *str == 's' ? Pen::square : Pen::butt;
                break;
            case textAlign:
                brush.align = *str == 'c' ? 1 : (*str == 'r' || *str == 'e') ? 2 : 0;
                break;
            case textBaseline: brush.middle = *str == 'm'; break;
            case font: {
                const char* size = std::strstr(str, "px");
                if (size) {
                    while (size > str && (size[-1] == '.' || (size[-1] >= '0' && size[-1] <= '9'))) --size;
                    brush.height = juce::jlimit(5.f, 72.f, std::strtof(size, nullptr));
                }
                brush.bold = std::strstr(str, "700 ") != nullptr || std::strstr(str, "bold ") != nullptr;
                break;
            }
            default: break;
        }
    }
    void label(JSContext* cx, JSValueConst v, float x, float y, float width) {
        const char* characters = JS_ToCString(cx, v);
        if (!characters) return;
        auto text = juce::String::fromUTF8(characters);
        JS_FreeCString(cx, characters);
        if (text.isEmpty() || width <= 0.f) return;
        const int w = juce::jlimit(1, 4096, juce::roundToInt(width));
        const int h = juce::roundToInt(brush.height * 1.5f);
        const auto justify = brush.align == 1 ? juce::Justification::centred :
                             brush.align == 2 ? juce::Justification::centredRight :
                                               juce::Justification::centredLeft;
        const int left = juce::roundToInt(x - .5f * float(brush.align * w));
        const int top = juce::roundToInt(y - .5f * h - (brush.middle ? 0.f : .36f * brush.height));
        colour(brush.fill);
        g->setFont(juce::Font(juce::FontOptions(brush.height * 1.16f, brush.bold ? juce::Font::bold : juce::Font::plain)));
        g->drawFittedText(text, left, top, w, h, justify, 1, .5f);
    }
    // Keep the drum map's 192 × 78 scalar field out of the interpreter.
    // This is the same marching-squares construction as the other editions,
    // including the periodic edge, saddle rule and traversal order.
    static JSValue contours(JSContext* cx, JSValueConst, int, JSValueConst* args) {
        const double width = scalar(args[0]), height = scalar(args[1]);
        const bool compact = JS_ToBool(cx, args[3]) > 0;
        const int nx = compact ? 128 : 192, ny = compact ? 54 : 78;
        const int stride = nx+1, size = stride*(ny+1), levels = compact ? 9 : 14;
        std::vector<float> field(size), row(stride);
        double wear[96];
        for (unsigned i=0; i<96; ++i) {
            auto val = JS_GetPropertyUint32(cx, args[2], i);
            if (JS_IsException(val)) return JS_EXCEPTION;
            wear[i] = scalar(val);
            JS_FreeValue(cx, val);
        }
        for (int j=0; j<3; ++j) {
            for (int i=0; i<=nx; ++i) {
                const double u = 32.*i/nx - .5;
                const int centre = int(std::floor(u+.5));
                double z = 0.;
                for (int k=centre-3; k<=centre+3; ++k) {
                    const auto a = wear[32*j+(k&31)];
                    if (a > 0.) z += a*std::exp(-.68*((u-k)*(u-k)));
                }
                row[i] = float(z);
            }
            for (int k=0; k<=ny; ++k) {
                const double v = 3.*k/ny-j-.5, gain = std::exp(-3.21*(v*v));
                for (int i=0; i<=nx; ++i) field[k*stride+i] += row[i]*gain;
            }
        }
        struct Link { int a=-1, b=-1; bool used=false; };
        std::vector<Link> graph(2*size);
        std::vector<int> order;
        auto add = [&](int a, int b) {
            if (graph[a].a<0) { graph[a].a=b; order.push_back(a); }
            else graph[a].b=b;
        };
        auto result = JS_NewArray(cx);
        if (JS_IsException(result)) return JS_EXCEPTION;
        for (int j=0; j<levels; ++j) {
            const double level = .046+.89*std::pow(double(j)/levels, 1.32);
            for (int k=0; k<ny; ++k) for (int i=0; i<nx; ++i) {
                const int a=k*stride+i, b=a+1, e=a+stride, g=e+1;
                const bool A=field[a]>level, B=field[b]>level, E=field[e]>level, G=field[g]>level;
                if (A==B && A==E && A==G) continue;
                int cross[4], count=0;
                if (A!=B) cross[count++]=a*2;
                if (B!=G) cross[count++]=b*2+1;
                if (G!=E) cross[count++]=e*2;
                if (E!=A) cross[count++]=a*2+1;
                if (count==4 && A!=((double(field[a])+field[b]+field[e]+field[g])*.25>level))
                    std::rotate(cross, cross+1, cross+4);
                for (int t=0; t<count; t+=2) {
                    add(cross[t], cross[t+1]);
                    add(cross[t+1], cross[t]);
                }
            }
            auto object = construct(cx, JS_UNDEFINED, 0, nullptr);
            if (JS_IsException(object)) { JS_FreeValue(cx,result); return JS_EXCEPTION; }
            auto& shape = *static_cast<Shape*>(JS_GetOpaque(object, pathClass()));
            auto follow = [&](int key) {
                int prev=-1;
                while (key>=0) {
                    const int a=key>>1, b=a+((key&1) ? stride : 1);
                    const double t=(level-field[a])/(double(field[b])-field[a]);
                    const float x=float(width*(a%stride+((key&1) ? 0. : t))/nx);
                    const float y=float(22+(height-36)*(a/stride+((key&1) ? t : 0.))/ny);
                    if (prev<0) shape.move(x,y); else shape.line(x,y);
                    auto& link=graph[key];
                    if (link.used) break;
                    link.used=true;
                    const int next=prev==link.a ? link.b : link.a;
                    prev=key; key=next;
                }
            };
            for (int key : order) if (!graph[key].used && graph[key].b<0) follow(key);
            for (int key : order) if (!graph[key].used) follow(key);
            for (int key : order) graph[key]=Link{};
            order.clear();
            if (JS_SetPropertyUint32(cx,result,unsigned(j),object)<0) {
                JS_FreeValue(cx,result); return JS_EXCEPTION;
            }
        }
        return result;
    }
    static JSValue dispatch(JSContext* cx, JSValueConst target, int argc, JSValueConst* args, int tag) {
        auto& self = *static_cast<Canvas*>(JS_GetContextOpaque(cx));
        const auto op = Action(tag);
        if (op <= ellipse) {
            if (op == close) {
                auto* path = static_cast<Shape*>(JS_GetOpaque(target, pathClass()));
                auto& shape = path ? *path : self.current;
                if (shape.started) shape.path.closeSubPath();
                return JS_UNDEFINED;
            }
            auto* path = static_cast<Shape*>(JS_GetOpaque(target, pathClass()));
            auto& shape = path ? *path : self.current;
            const auto x = scalar(args[0]), y = scalar(args[1]);
            if (op == lineTo) shape.line(x, y);
            else if (op == moveTo) shape.move(x, y);
            else if (op == quadratic) {
                if (!shape.started) shape.move(x, y);
                shape.path.quadraticTo(x, y, scalar(args[2]), scalar(args[3]));
            } else if (op == cubic) {
                if (!shape.started) shape.move(x, y);
                shape.path.cubicTo(x, y, scalar(args[2]), scalar(args[3]), scalar(args[4]), scalar(args[5]));
            } else if (op == rectangle) {
                shape.path.addRectangle(x, y, scalar(args[2]), scalar(args[3]));
                shape.started = true;
            } else {
                // The prints use complete circles and axis-aligned ellipses.
                const float rx = scalar(args[2]), ry = op == arc ? rx : scalar(args[3]);
                if (rx > 0 && ry > 0) {
                    shape.path.addEllipse(x - rx, y - ry, 2*rx, 2*ry);
                    shape.started = true;
                }
            }
            return JS_UNDEFINED;
        }
        if (!self.g) return JS_UNDEFINED;
        auto& b = self.brush;
        switch (op) {
            case beginPath: self.current.clear(); break;
            case stroke: case fill: case clip: {
                auto* path = argc ? static_cast<Shape*>(JS_GetOpaque(args[0], pathClass())) : nullptr;
                self.paint(op, path ? *path : self.current);
                break;
            }
            case fillRect: {
                self.colour(b.fill);
                const float x=scalar(args[0]), y=scalar(args[1]), w=scalar(args[2]), h=scalar(args[3]);
                self.g->fillRect(std::min(x, x+w), std::min(y, y+h), std::abs(w), std::abs(h));
                break;
            }
            case fillText:
                self.label(cx, args[0], scalar(args[1]), scalar(args[2]), argc>3 ? scalar(args[3]) : 1536.f);
                break;
            case save:
                if (self.depth == self.saved.size()) return JS_ThrowRangeError(cx, "Paint stack full");
                self.saved[self.depth++] = b;
                self.g->saveState();
                break;
            case restore: self.pop(); break;
            case dash:
                for (int j=0; j<2; ++j) {
                    JSValue value=JS_GetPropertyUint32(cx, args[0], j);
                    b.dashes[j]=scalar(value);
                    JS_FreeValue(cx, value);
                }
                break;
            case lineWidth: b.width = juce::jlimit(.02f, 256.f, scalar(args[0])); break;
            case globalAlpha: b.alpha = juce::jlimit(0.f, 1.f, scalar(args[0])); break;
            default: {
                const char* str = JS_ToCString(cx, args[0]);
                if (!str) return JS_EXCEPTION;
                self.attribute(op, str);
                JS_FreeCString(cx, str);
                break;
            }
        }
        return JS_UNDEFINED;
    }
public:
    void install(JSContext* cx) {
        JS_SetContextOpaque(cx, this);
        auto* runtime = JS_GetRuntime(cx);
        if (!JS_IsRegisteredClass(runtime, pathClass())) {
            JSClassDef definition {};
            definition.class_name = "Path2D";
            definition.finalizer = finalize;
            if (JS_NewClass(runtime, pathClass(), &definition) < 0) return;
        }
        JSValue global = JS_GetGlobalObject(cx);
        JSValue context = JS_NewObject(cx), prototype = JS_NewObject(cx);
        struct Binding { const char* key; Action op; int count; };
        constexpr Binding bindings[] = {
            {"moveTo",moveTo,2},{"lineTo",lineTo,2},{"quadraticCurveTo",quadratic,4},
            {"bezierCurveTo",cubic,6},{"closePath",close,0},{"rect",rectangle,4},
            {"arc",arc,5},{"ellipse",ellipse,7},{"beginPath",beginPath,0},
            {"stroke",stroke,0},{"fill",fill,0},{"clip",clip,0},{"save",save,0},
            {"restore",restore,0},{"fillRect",fillRect,4},{"fillText",fillText,3},
            {"setLineDash",dash,1},{"strokeStyle",strokeStyle,1},{"fillStyle",fillStyle,1},
            {"lineWidth",lineWidth,1},{"globalAlpha",globalAlpha,1},{"lineJoin",lineJoin,1},
            {"lineCap",lineCap,1},{"font",font,1},{"textAlign",textAlign,1},
            {"textBaseline",textBaseline,1}
        };
        for (auto binding : bindings) {
            auto method=JS_NewCFunctionMagic(cx, dispatch, binding.key, binding.count, JS_CFUNC_generic_magic, binding.op);
            if (binding.op >= strokeStyle) {
                auto atom=JS_NewAtom(cx, binding.key);
                JS_DefinePropertyGetSet(cx, context, atom, JS_UNDEFINED, method, JS_PROP_CONFIGURABLE);
                JS_FreeAtom(cx, atom);
            } else {
                if (binding.op<=ellipse)
                    JS_SetPropertyStr(cx, prototype, binding.key, JS_DupValue(cx, method));
                JS_SetPropertyStr(cx, context, binding.key, method);
            }
        }
        JS_SetPropertyStr(cx, context, "contours", JS_NewCFunction(cx, contours, "contours", 4));
        auto ctor=JS_NewCFunction2(cx, construct, "Path2D", 0, JS_CFUNC_constructor, 0);
        JS_SetConstructor(cx, ctor, prototype);
        JS_SetClassProto(cx, pathClass(), prototype);
        JS_SetPropertyStr(cx, global, "Path2D", ctor);
        JS_SetPropertyStr(cx, global, "ctx", context);
        JS_FreeValue(cx, global);
    }
    void begin(juce::Graphics& graphics) {
        if (g) end();
        g = &graphics;
        g->saveState();
        brush = Brush{};
        current.clear();
    }
    void end() {
        if (!g) return;
        while (depth) pop();
        g->restoreState();
        g = nullptr;
    }
};
} // namespace dapres
