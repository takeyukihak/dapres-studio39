// D’APRÈS Studio 30. Native JUCE front panel, 2026-12-29.
#include "Processor.h"
#include "../imprint/Field.h"
#include "inflection/Curve.h"
#if DAPRES_KIND == 4
 #include "frost/DXBank.h"
#endif
#include <array>
#include <cmath>
#include <memory>

namespace {
using namespace juce;
using State = AudioProcessorValueTreeState;
using Rect = Rectangle<int>;
const Colour ink(0xff171817), silver(0xffe1e1e1), blue(0xff0048bd), red(0xfffe021e), yellow(0xfff5ed59);
// Original Studio 30 wordmark by D’APRÈS, black variant.
constexpr char logo[] = R"svg(<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 7985 1965"><g transform="translate(0 1943) scale(1 -1)" fill="#171817"><path transform="translate(-135)" d="M659 0H273V263H644Q788 263 885.5 314.0Q983 365 1032.0 472.0Q1081 579 1081 746Q1081 912 1031.5 1018.5Q982 1125 885.5 1176.0Q789 1227 646 1227H266V1490H664Q888 1490 1049.5 1400.5Q1211 1311 1298.0 1144.5Q1385 978 1385 746Q1385 513 1298.0 346.0Q1211 179 1048.5 89.5Q886 0 659 0ZM440 1490V0H135V1490Z"/><path fill="#FE021E" d="M1293 1490h420l-130 -850h-420z"/><path transform="translate(1742)" d="M49 0 558 1490H958L1480 0H1141L902 719Q859 858 814.5 1023.5Q770 1189 721 1385H788Q740 1188 698.5 1021.5Q657 855 616 719L386 0ZM367 346V585H1162V346Z"/><path transform="translate(3165)" d="M135 0V1490H716Q886 1490 1005.0 1425.5Q1124 1361 1186.5 1247.5Q1249 1134 1249 987Q1249 839 1185.5 726.5Q1122 614 1001.5 550.5Q881 487 709 487H335V733H660Q754 733 814.5 765.5Q875 798 904.5 855.0Q934 912 934 987Q934 1062 904.5 1118.5Q875 1175 814.0 1206.5Q753 1238 659 1238H440V0Z"/><path transform="translate(4357)" d="M135 0V1490H716Q886 1490 1005.0 1430.0Q1124 1370 1186.5 1261.0Q1249 1152 1249 1005Q1249 858 1185.5 751.5Q1122 645 1001.5 588.5Q881 532 709 532H315V779H660Q754 779 814.0 804.5Q874 830 904.0 880.5Q934 931 934 1005Q934 1081 904.0 1132.5Q874 1184 813.5 1211.0Q753 1238 659 1238H440V0ZM964 0 601 678H932L1302 0Z"/><path transform="translate(5602)" d="M135 0V1490H1132V1237H440V877H1080V628H440V253H1134V0ZM533 1632 327 1943H605L744 1632Z"/><path transform="translate(6729)" d="M681 -22Q502 -22 369.5 33.0Q237 88 163.0 196.0Q89 304 85 462H382Q388 387 427.0 336.5Q466 286 531.0 261.0Q596 236 678 236Q760 236 820.5 259.5Q881 283 915.0 326.0Q949 369 949 426Q949 477 918.5 511.5Q888 546 831.0 571.0Q774 596 692 615L528 656Q339 702 232.0 800.5Q125 899 125 1061Q125 1196 197.5 1297.0Q270 1398 396.5 1454.0Q523 1510 685 1510Q850 1510 973.0 1453.5Q1096 1397 1165.0 1296.5Q1234 1196 1236 1065H941Q933 1155 864.5 1204.0Q796 1253 682 1253Q605 1253 550.0 1231.0Q495 1209 466.5 1170.0Q438 1131 438 1081Q438 1026 471.0 989.5Q504 953 559.0 930.5Q614 908 676 893L811 860Q905 839 986.0 803.0Q1067 767 1128.0 714.5Q1189 662 1222.5 590.0Q1256 518 1256 424Q1256 289 1188.0 188.5Q1120 88 991.0 33.0Q862 -22 681 -22Z"/></g></svg>)svg";
constexpr int widthPx=888, pad=24, fieldY=77, fieldH=214, rowY=308, rowH=133;
#if DAPRES_KIND == 4
constexpr int rows=2;
constexpr auto productName="Frost", number="04", selector="MODE", engine="Clouds";
#elif DAPRES_KIND == 29
constexpr int rows=1;
constexpr auto productName="Inflection", number="29", selector="SCORE", engine="Rings";
#elif DAPRES_KIND != 17
constexpr int rows=1;
constexpr auto& mod=dapres::getModule(DAPRES_KIND);
constexpr auto productName=mod.name, number=mod.number, selector="MODE", engine=mod.reference;
#else
constexpr int rows=1;
constexpr auto productName="Resonance", number="17", selector="MODEL", engine="Rings";
#endif
constexpr int heightPx = rowY+rows*rowH+46;
const Rect field(pad,fieldY,840,fieldH);
constexpr int printTop = DAPRES_KIND == 29 ? 34 : 42;
constexpr int printHeight = DAPRES_KIND == 29 ? 170 : 172;
constexpr int printWidth = 840;

Font face(float height, bool bold=true, float spacing=0.f) {
    return Font(FontOptions(height, bold ? Font::bold : Font::plain)).withExtraKerningFactor(spacing);
}
void text(Graphics& g, String value, Rect area, float size, Colour colour,
          Justification align=Justification::centredLeft, bool bold=true, float spacing=0.f) {
    g.setColour(colour);
    g.setFont(face(size,bold,spacing));
    g.drawFittedText(value,area,align,1,.76f);
}

struct PanelStyle final : LookAndFeel_V4 {
    PanelStyle() {
        setColour(ComboBox::textColourId, silver);
        setColour(PopupMenu::backgroundColourId, ink);
        setColour(PopupMenu::textColourId, silver);
        setColour(PopupMenu::highlightedBackgroundColourId,yellow);
        setColour(PopupMenu::highlightedTextColourId,ink);
        setColour(Slider::textBoxBackgroundColourId,Colours::transparentBlack);
        setColour(Slider::textBoxOutlineColourId,Colours::transparentBlack);
        setColour(Slider::textBoxTextColourId, ink);
        setColour(TextEditor::backgroundColourId, Colours::white);
        setColour(TextEditor::textColourId, ink);
        setColour(TextEditor::highlightColourId,blue);
        setColour(TextEditor::highlightedTextColourId,Colours::white);
    }
    Font getComboBoxFont(ComboBox& c) override { return face(c.getWidth()<200?15:17); }
    void positionComboBoxText(ComboBox& c,Label& l) override {
        l.setBounds(10,0,c.getWidth()-42,c.getHeight());
        l.setFont(getComboBoxFont(c));
    }
    void drawComboBox(Graphics& g,int w,int h,bool down,int,int,int,int,ComboBox& c) override {
        g.fillAll((down||c.isMouseOver(true)||c.hasKeyboardFocus(true))?blue:ink);
        g.setColour(yellow);
        const float x=w-19.f,y=h*.5f;
        Path arrow;
        arrow.addTriangle(x-5,y-3,x+5,y-3,x,y+3);
        g.fillPath(arrow);
    }
    void drawButtonBackground(Graphics& g,Button& btn,const Colour&,bool over,bool pressed) override {
        bool on=btn.getToggleState();
        g.setColour(on ? ink : (over||pressed ? Colours::white : silver));
        g.fillRect(btn.getLocalBounds());
        g.setColour(btn.hasKeyboardFocus(true) ? blue : ink);
        g.drawRect(btn.getLocalBounds(),btn.hasKeyboardFocus(true)?2:1);
        g.setColour(on?(btn.getName()=="BYPASS"? red:yellow):ink.withAlpha(.24f));
        g.fillEllipse(11.f,btn.getHeight()*.5f-4.f,8.f,8.f);
    }
    void drawButtonText(Graphics& g,TextButton& b,bool,bool) override {
        text(g,b.getButtonText(),b.getLocalBounds().withTrimmedLeft(18),14,b.getToggleState()?silver:ink,
             Justification::centred,true,.04f);
    }
    Label* createSliderTextBox(Slider& slider) override {
        auto* l=LookAndFeel_V4::createSliderTextBox(slider);
        l->setFont(face(15,true,.02f));
        return l;
    }
    void drawRotarySlider(Graphics& g,int x,int y,int w,int h,float pos,float start,float end,Slider& s) override {
        const float cx=x+w*.5f,cy=y+h*.5f+2.f;
        const float r=jmin(w,h)*.5f-12.f, a=start+(end-start)*pos;
        if (r<3) return;
        const bool hot=s.isMouseOverOrDragging()||s.hasKeyboardFocus(true);
        auto line=[&](float angle,float from,float to,float thickness) {
            const float dx=std::sin(angle),dy=-std::cos(angle);
            g.drawLine(cx+from*dx,cy+from*dy,cx+to*dx,cy+to*dy,thickness);
        };
        g.setColour(ink);
        for (int k=0;k<=20;++k) line(start+(end-start)*k/20,r+6,r+(k%5?8:11),k%5?.75f:1.5f);
        Path arc;
        arc.addCentredArc(cx,cy,r+4,r+4,0,start,a,true);
        g.setColour(hot?blue:ink);
        g.strokePath(arc,PathStrokeType(2.4f));
        g.setColour(ink.withAlpha(.24f));
        g.fillEllipse(cx-r,cy-r+2,2*r,2*r);
        g.setColour(ink);
        g.fillEllipse(cx-r,cy-r,2*r,2*r);
        g.setColour(hot?blue:Colour(0xff30312f));
        g.fillEllipse(cx-r+2,cy-r+1,2*r-4,2*r-5);
        g.setColour(Colours::white);
        line(a,r*.29f,r-3.f,2.7f);
        g.setColour(red);
        line(a,r-4.f,r+1,3.4f);
    }
};

struct Dial final : Slider {
    String caption;
    std::unique_ptr<State::SliderAttachment> link;
    void init(State& state,String id,String label) {
        caption=label;
        setName(label);
        setTitle(label);
        setSliderStyle(RotaryHorizontalVerticalDrag);
        setRotaryParameters(MathConstants<float>::pi*1.24f,MathConstants<float>::pi*2.76f,true);
        setTextBoxStyle(TextBoxBelow,false,106,22);
        setMouseDragSensitivity(190);
        link=std::make_unique<State::SliderAttachment>(state,id,*this);
        const bool pct=id!="pitch"&&id!="tempo"&&id!="root"&&id!="span";
        textFromValueFunction=[id,pct](double v) {
            if (id=="repeat") return v==0 ? String("Off") : String(roundToInt(v*160.))+" ms";
            if (pct) return String(100*v,1)+"%";
            if (id=="root") return String(roundToInt(v))+"  "+MidiMessage::getMidiNoteName(roundToInt(v),true,true,4);
            if (id=="tempo") return String(v,1)+" BPM";
            return String(v,id=="pitch"?1:0)+" st";
        };
        valueFromTextFunction=[pct,id](const String& v) {
            return v.getDoubleValue()/(id=="repeat"?160:(pct?100:1));
        };
        updateText();
    }
};
struct Switch final : TextButton {
    std::unique_ptr<State::ButtonAttachment> link;
    void init(State& state,String id,String name) {
        setButtonText(name); setName(name); setTitle(name);
        setClickingTogglesState(true);
        link=std::make_unique<State::ButtonAttachment>(state,id,*this);
    }
};

class Panel final : public Component, private Timer {
public:
    explicit Panel(DapresProcessor& p):proc(p),state(p.state),imprint(p.meter,DAPRES_KIND,p.state) {
        setLookAndFeel(&style);
        setOpaque(true);
        setSize(widthPx,heightPx);
        imprint.setInterceptsMouseClicks(false,false);
        addAndMakeVisible(imprint);
        imprint.setBounds(pad,fieldY+printTop,printWidth,printHeight);
        mark=Drawable::createFromImageData(logo,sizeof(logo)-1);
        addAndMakeVisible(menu);
        menu.setTitle(selector);
        menu.setBounds(503,21,239,37);
        if (state.getParameter("bypass")) {
            bypass.init(state,"bypass","BYPASS");
            addAndMakeVisible(bypass);
            bypass.setBounds(754,21,110,37);
        } else menu.setBounds(503,21,361,37);
#if DAPRES_KIND == 4
        choice("mode");
        if(auto* v=dynamic_cast<AudioParameterChoice*>(state.getParameter("study"))){
            variation.addItemList(v->choices,1);variation.setTitle("Variation");addAndMakeVisible(variation);
            variation.setBounds(423,21,191,37);menu.setBounds(620,21,122,37);studyLink=std::make_unique<State::ComboBoxAttachment>(state,"study",variation);
        }
        dial("position","Position"); dial("size","Size"); dial("density","Density");
        dial("texture","Texture"); dial("pitch","Pitch"); dial("spread","Spread");
        dial("feedback","Feedback"); dial("reverb","Reverb"); dial("scan","Scan");
        dial("mix","Mix"); dial("level","Level");
        toggle("freeze","FREEZE");
        auto recall=[this](ComboBox& box,const String& title,const String& fresh,
                           const String& earlier,DapresProcessor::FrostOption flag){
            box.setTitle(title);
            box.addItem(fresh,1);
            box.addItem(earlier,2);
            box.setBounds(341,heightPx-36,206,29);
            addChildComponent(box);
            box.onChange=[this,&box,flag]{
                const auto id=box.getSelectedId();
                if(id==1 || id==2)proc.editFrostOption(flag,id==2);
            };
        };
        recall(scanClock,"Scan clock","Scan / Host tempo","Scan / 112 BPM",DapresProcessor::scan112);
        recall(stretchVersion,"Stretch version","SP Stretch / 05","SP Stretch / 06",DapresProcessor::stretch06);
        recall(verbVersion,"Oliverb version","Oliverb / 05","Oliverb / 03-04",DapresProcessor::oliverb03);
        dxMenu.setBounds(341,heightPx-36,206,29);
        dxMenu.setTitle("DX7 banks");dxMenu.setName("DX7 banks");
        dxMenu.setDescription("Choose Factory or User 1 to 3. Import, export or clear a DX7 bank.");
        dxMenu.setWantsKeyboardFocus(true);
        dxMenu.onClick=[this]{showDX();};addChildComponent(dxMenu);
        dxVoice.setBounds(399,fieldY+7,245,32);
        dxVoice.setTitle("DX7 voice");dxVoice.setName("DX7 voice");
        dxVoice.setDescription("Choose one of 32 voices. This also sets Density.");
        dxVoice.setWantsKeyboardFocus(true);
        dxVoice.onChange=[this]{
            const int voice=dxVoice.getSelectedId()-1;
            if(!currentDX(dxDisplayed)||!isPositiveAndBelow(voice,32))return;
            auto* density=state.getParameter("density");
            density->beginChangeGesture();
            density->setValueNotifyingHost((voice+.5f)/32.f);
            density->endChangeGesture();
        };
        addChildComponent(dxVoice,0);
        refreshRecall();
#elif DAPRES_KIND == 29
        for(int i=0;i<8;++i) {
            hp[i]=state.getParameter("h"+String(i));
            tp[i]=state.getParameter("t"+String(i));
        }
        menu.setBounds(610,21,132,37);
        rotateHeights.setButtonText("Rotate");addAndMakeVisible(rotateHeights);rotateHeights.setBounds(503,21,102,37);
        rotateHeights.onClick=[this]{
            const double tail=actual(hp[7]);
            for(int i=7;i>0;--i)edit(hp[i],actual(hp[i-1]));
            edit(hp[0],tail);refreshCurve();
        };
        menu.addItemList(StringArray{"Folds","Breath","Skipping","Across"},1);
        menu.setTextWhenNothingSelected("Custom");
        menu.onChange=[this]{if(menu.getSelectedId()>0) loadScore(menu.getSelectedId()-1);};
        dial("art","Articulation"); dial("tempo","Local tempo"); dial("root","Root");
        dial("span","Range"); dial("level","Level");
        toggle("sync","SYNC");
        refreshCurve();
#elif DAPRES_KIND != 17
        if constexpr(mod.count>1)choice("model");
        else {menu.addItem("Equalizer",1);menu.setSelectedId(1,dontSendNotification);menu.setEnabled(false);}
        for(int i=0;i<5;++i)dial(dapres::keys[i],mod.control[i]);
        dial("level","Level");
#else
        choice("model");
        if(auto* v=dynamic_cast<AudioParameterChoice*>(state.getParameter("snap"))){
            variation.addItemList(v->choices,1);variation.setTitle("Pitch grid");addAndMakeVisible(variation);
            variation.setBounds(423,21,128,37);menu.setBounds(557,21,185,37);
            studyLink=std::make_unique<State::ComboBoxAttachment>(state,"snap",variation);
        }
        dial("structure","Structure"); dial("brightness","Brightness"); dial("damping","Decay");
        dial("position","Position"); dial("repeat","Double strike"); dial("level","Level");
#endif
        startTimerHz(30);
    }
    ~Panel() override {
        stopTimer();
#if DAPRES_KIND == 4
        dxClosing=true;
        dxChooser.reset();
        dxDialog.close();
#endif
#if DAPRES_KIND == 29
        releasePoint();
#endif
        setLookAndFeel(nullptr);
    }
    void paint(Graphics& g) override {
        g.fillAll(silver);
        if (mark) mark->drawWithin(g,{24,20,126,31},RectanglePlacement::centred,1);
        else text(g,String::fromUTF8("D’APRÈS"),{24,14,126,48},28,ink);
        g.setColour(ink);g.drawRect(174,22,36,35,1);
        text(g,number,{174,22,36,35},21,ink,Justification::centred);
        text(g,productName,{221,10,204,58},38,ink,Justification::centredLeft,true,-.04f);
#if DAPRES_KIND != 4 && DAPRES_KIND != 17
        text(g,selector,{421,21,70,37},13,ink,Justification::centredRight,true,.08f);
#endif
        drawDisplay(g);
        for(int i=0;i<used;++i) {
            const auto& d=dials[i];
            text(g,d.caption,{d.getX(),d.getY()-18,d.getWidth(),20},16,ink,Justification::centred);
        }
        g.setColour(ink.withAlpha(.19f));
        for (int i=1;i<6;++i)
            g.fillRect(pad+i*140,rowY+5,1,rows*rowH-21);
        if (rows==2) g.fillRect(pad,rowY+rowH-6,840,1);
        const int edge=heightPx-43;
        g.setColour(ink);g.fillRect(pad,edge,840,1);
        text(g,"NATIVE  07     /     "+String(productName).toUpperCase(),{pad,edge+1,390,40},
             13,ink,Justification::centredLeft,true,.09f);
#if DAPRES_KIND == 29
        text(g,String::fromUTF8("D’APRÈS score   /   Rings DSP by Émilie Gillet"),{370,edge+1,494,40},
             14,ink,Justification::centredRight,false);
#else
        text(g,String(engine)+String::fromUTF8(dapres::isFilter(DAPRES_KIND)?" circuit   /   Émilie Gillet":" DSP   /   Émilie Gillet"),{426,edge+1,438,40},
             14,ink,Justification::centredRight,false);
#endif
    }
private:
    PanelStyle style;
    DapresProcessor& proc;
    State& state;
    dapres::Field imprint;
    std::unique_ptr<Drawable> mark;
    TextButton rotateHeights;ComboBox variation;std::unique_ptr<State::ComboBoxAttachment> studyLink;
    ComboBox menu;
    std::unique_ptr<State::ComboBoxAttachment> menuLink;
    std::array<Dial,11> dials;
    int used=0;
    Switch special,bypass;
    float lamp=0;
    void choice(const String& id) {
        if (auto* parameter=dynamic_cast<AudioParameterChoice*>(state.getParameter(id))) {
            menu.addItemList(parameter->choices,1);
            menuLink=std::make_unique<State::ComboBoxAttachment>(state,id,menu);
        }
    }
    void dial(const String& id,const String& name) {
        const int i=used++;
        auto& d=dials[i];
        addAndMakeVisible(d); d.init(state,id,name);
        d.setBounds(pad+140*(i%6)+3,rowY+18+(i/6)*rowH,134,104);
    }
    void toggle(const String& id,const String& label) {
        addAndMakeVisible(special);
        special.init(state,id,label);
        special.setBounds(740,rowY+(rows-1)*rowH+40,108,44);
    }
#if DAPRES_KIND == 4
    // The footer shows only the choice used by the current algorithm.
    TextButton dxMenu;
    ComboBox dxVoice;
    std::unique_ptr<FileChooser> dxChooser;
    ScopedMessageBox dxDialog;
    bool dxClosing=false;
    struct DXContext { int study=-1; unsigned revision=0; };
    DXContext dxDisplayed;
    int dxLastVoice=-1;
    bool currentDX(DXContext context)const{
        return !dxClosing && context.study>=31 && context.study<=35
            && context.study==int(state.getRawParameterValue("study")->load())
            && context.revision==proc.dxRevision.load();
    }
    void refreshDX(int study){
        const bool show=study>=31&&study<=35;
        dxMenu.setVisible(show);
        dxVoice.setVisible(show);
        if(!show){
            if(dxVoice.isPopupActive())dxVoice.hidePopup();
            dxDisplayed={};
            return;
        }
        const auto revision=proc.dxRevision.load();
        if(dxDisplayed.study!=study||dxDisplayed.revision!=revision){
            // Name extraction and bank copies belong on the message thread,
            // and only when the host recalled or the user changed a bank.
            const auto b=proc.getDX();
            if(revision!=proc.dxRevision.load())return;
            dxDisplayed={study,revision};
            dxMenu.setButtonText(b.selected?"DX7 / User "+String(b.selected):"DX7 / Factory");
            if(dxVoice.isPopupActive())dxVoice.hidePopup();
            dxVoice.clear(dontSendNotification);
            dapres::DXBank names;
            const bool named=b.selected!=0 && names.assign(b.slots[b.selected-1].getData(),
                                                          b.slots[b.selected-1].getSize());
            static const char* const factoryNames[5][32]={
            #include "FactoryNames.inc"
            };
            for(int i=0;i<32;++i)
                dxVoice.addItem(named?String(names.voiceName(i)):String(factoryNames[study-31][i]),i+1);
            dxLastVoice=-1;
        }
        const float value=state.getRawParameterValue("density")->load();
        const int index=std::isfinite(value)?jlimit(0,31,int(jlimit(0.f,1.f,value)*32.f)):0;
        if(index!=dxLastVoice&&!dxVoice.isPopupActive()){
            dxVoice.setSelectedId(index+1,dontSendNotification);
            dxLastVoice=index;
        }
    }
    void dxError(const String& reason){
        dxDialog=NativeMessageBox::showScopedAsync(MessageBoxOptions()
            .withIconType(MessageBoxIconType::WarningIcon).withTitle("Frost DX7")
            .withMessage(reason).withButton("OK").withAssociatedComponent(this),[](int){});
    }
    void confirmDX(DXContext context,const String& action,const String& message,
                   std::function<void(Panel&)> commit){
        dxMenu.setEnabled(false);
        dxDialog=NativeMessageBox::showScopedAsync(MessageBoxOptions()
            .withIconType(MessageBoxIconType::WarningIcon).withTitle("Frost DX7")
            .withMessage(message).withButton(action).withButton("Cancel").withAssociatedComponent(this),
            [safe=Component::SafePointer<Panel>(this),context,commit=std::move(commit)](int result){
                if(!safe||safe->dxClosing)return;
                safe->dxMenu.setEnabled(true);
                if(result==1&&safe->currentDX(context))commit(*safe);
            });
    }
    void writeDX(const File& file,const MemoryBlock& bytes){
        // A failed or partial write must leave an existing user file intact.
        TemporaryFile temp(file,TemporaryFile::useHiddenFile);
        MemoryBlock readback;
        if(!DapresProcessor::Banks::check(bytes)
           ||!temp.getFile().appendData(bytes.getData(),bytes.getSize())
           ||!temp.getFile().loadFileAsData(readback)||readback!=bytes
           ||!temp.overwriteTargetFileWithTemporary())
            dxError("Could not save the complete DX7 bank. Choose a writable folder and try again.");
    }
    void chooseDX(DXContext context,int slot,bool exporting){
        const auto label="User "+String(slot+1);
        const auto initial=exporting?File::getSpecialLocation(File::userDocumentsDirectory)
            .getChildFile("Frost-User-"+String(slot+1)+".syx"):File{};
        dxMenu.setEnabled(false);
        dxChooser=std::make_unique<FileChooser>(exporting?"Export DX7 bank from "+label:
            "Import 32 DX7 voices into "+label,initial,"*.syx",true,false,this);
        const auto mode=exporting?(FileBrowserComponent::saveMode|FileBrowserComponent::warnAboutOverwriting)
                                 :FileBrowserComponent::openMode;
        dxChooser->launchAsync(mode|FileBrowserComponent::canSelectFiles,
            [safe=Component::SafePointer<Panel>(this),context,slot,label,exporting](const FileChooser& chooser){
                if(!safe||safe->dxClosing)return;
                safe->dxMenu.setEnabled(true);
                auto file=chooser.getResult();
                if(file==File{}||!safe->currentDX(context))return;
                auto banks=safe->proc.getDX();
                if(exporting){
                    if(banks.selected!=slot+1)return;
                    const auto& bytes=banks.slots[slot];
                    if(file.getFileExtension().isEmpty()){
                        file=file.withFileExtension(".syx");
                        // The chooser approved the path before adding the suffix.
                        if(file.exists()){
                            safe->confirmDX(context,"Replace","Replace "+file.getFileName()+"?",
                                [file,bytes](Panel& p){p.writeDX(file,bytes);});
                            return;
                        }
                    }
                    if(!file.hasFileExtension("syx"))return safe->dxError("Choose a file ending in .syx.");
                    safe->writeDX(file,bytes);
                    return;
                }
                MemoryBlock input(dapres::DXBank::bytes);
                FileInputStream stream(file);
                if(!file.hasFileExtension("syx")||!stream.openedOk()
                   ||stream.getTotalLength()!=int64(input.getSize())
                   ||stream.read(input.getData(),int(input.getSize()))!=int(input.getSize())
                   ||!DapresProcessor::Banks::check(input))
                    return safe->dxError("Choose a valid 4,104-byte DX7 bulk dump (.syx) with 32 voices.");
                auto save=[slot,input=std::move(input)](Panel& p) mutable {
                    auto updated=p.proc.getDX();
                    updated.slots[slot]=std::move(input);
                    updated.selected=slot+1;
                    p.proc.applyDX(std::move(updated));
                };
                if(banks.slots[slot].getSize()!=0)
                    safe->confirmDX(context,"Replace","Replace all 32 voices in "+label+"?",std::move(save));
                else if(safe->currentDX(context))save(*safe);
            });
    }
    void showDX(){
        const auto context=dxDisplayed;
        if(!currentDX(context))return;
        const auto banks=proc.getDX();
        PopupMenu popup;
        popup.addSectionHeader("Active bank");
        popup.addItem(1,"Factory",true,!banks.selected);
        for(int i=0;i<3;i++){
            const bool loaded=banks.slots[i].getSize()!=0;
            popup.addItem(2+i,"User "+String(i+1)+(loaded?"":" (empty)"),loaded,banks.selected==i+1);
        }
        popup.addSectionHeader("Import .syx");
        for(int i=0;i<3;++i)
            popup.addItem(5+i,String(banks.slots[i].getSize()?"Replace User ":"Import into User ")+String(i+1)+"...");
        popup.addSeparator();
        popup.addItem(8,"Export selected bank as .syx...",banks.selected!=0);
        popup.addItem(9,"Clear selected bank...",banks.selected!=0);
        popup.showMenuAsync(PopupMenu::Options().withTargetComponent(&dxMenu).withDeletionCheck(*this),
            [safe=Component::SafePointer<Panel>(this),context](int id){
                if(!safe||id<=0||id>9||!safe->currentDX(context))return;
                auto b=safe->proc.getDX();
                if(id<=4){
                    if(b.selected!=id-1){b.selected=id-1;safe->proc.applyDX(std::move(b));}
                }else if(id<=7)safe->chooseDX(context,id-5,false);
                else if(b.selected&&id==8)safe->chooseDX(context,b.selected-1,true);
                else if(b.selected&&id==9){
                    const auto slot=b.selected;
                    safe->confirmDX(context,"Clear","Clear all 32 voices in User "+String(slot)+" and switch to Factory?",
                        [slot](Panel& p){
                            auto update=p.proc.getDX();
                            if(update.selected!=slot)return;
                            update.slots[slot-1].reset();
                            update.selected=0;
                            p.proc.applyDX(std::move(update));
                        });
                }
            });
    }
    ComboBox scanClock, verbVersion, stretchVersion;
    void refreshRecall(){
        const int study=int(state.getRawParameterValue("study")->load());
        auto refresh=[this](ComboBox& box,bool show,DapresProcessor::FrostOption flag){
            box.setVisible(show);
            if(show && !box.isPopupActive()){
                const int id=proc.frostOption(flag)?2:1;
                if(box.getSelectedId()!=id)box.setSelectedId(id,dontSendNotification);
            }
        };
        const auto name=study>=31&&study<=35?"Voice":"Density";
        if(dials[2].caption!=name){dials[2].caption=name;dials[2].setName(name);repaint();}
        refreshDX(study);
        refresh(scanClock,study==0,DapresProcessor::scan112);
        refresh(stretchVersion,study==10,DapresProcessor::stretch06);
        refresh(verbVersion,study==13,DapresProcessor::oliverb03);
    }
#endif
    void timerCallback() override {
#if DAPRES_KIND == 4
        refreshRecall();
#endif
        lamp=jmax(lamp*.46f,jlimit(0.f,1.f,proc.activity.load()));
#if DAPRES_KIND == 29
        refreshCurve();
#endif
        repaint(field);
    }
    // Three glyphs, built from the feedback path, struck plates and eight knots.
    void symbol(Graphics& g) const {
        Graphics::ScopedSaveState save(g);
        g.addTransform(AffineTransform::translation(40.f,float(fieldY+12)));
        g.setColour(blue);
#if DAPRES_KIND == 4
        for (int i=0;i<3;++i) g.drawEllipse(i*6.f,3.f,16.f,16.f,3.f);
#elif DAPRES_KIND == 29
        Path glyph;
        glyph.startNewSubPath(0,19);glyph.lineTo(9,3);glyph.lineTo(17,18);glyph.lineTo(26,2);
        g.strokePath(glyph,PathStrokeType(3.4f));
        g.fillEllipse(5.5f,0.f,7,7);g.fillEllipse(13.5f,14.5f,7,7);
#elif DAPRES_KIND == 1
        for(int i=0;i<3;++i) { g.drawLine(13,11,2,3+i*8,2.5f);g.drawLine(13,11,25,3+i*8,2.5f); }
#elif DAPRES_KIND == 2
        for(int i=0;i<3;++i){g.drawLine(1+i*5,1,1+i*5,20-i*5,3);g.drawLine(26-i*5,1,26-i*5,20-i*5,3);}
#elif DAPRES_KIND == 3
        for(int i=0;i<4;++i){g.drawLine(2+i*7,4+(i%2)*9,2+i*7,12+(i%2)*9,3);g.fillEllipse(0.f+7*i,float((i%2)*9),5,5);}
#elif DAPRES_KIND == 6
        g.drawLine(0,2,24,20,3);g.drawLine(0,20,24,2,3);
        g.drawLine(16,2,25,2,3);g.drawLine(24,1,24,9,3);
        g.drawLine(16,20,25,20,3);g.drawLine(24,13,24,21,3);
#elif DAPRES_KIND == 16
        g.drawEllipse(3,1,21,21,2);
        for(int i=0;i<4;++i)g.fillEllipse(float(10+10*std::cos(i*1.570796)),float(8+10*std::sin(i*1.570796)),6,6);
#elif DAPRES_KIND == 19
        g.drawLine(0,3,24,20,3);g.drawLine(0,20,24,3,3);g.fillRect(0,0,5,7);g.fillRect(20,16,5,7);
#elif DAPRES_KIND == 20
        for(int i=0;i<3;++i) {g.drawLine(0,3+i*5,12,3+i*5,2.5f);g.drawLine(12,3+i*5,24,20,2.5f);}
#elif DAPRES_KIND == 21
        for(int i=0;i<4;++i)g.drawLine(1+i*6,3*i,1+i*6,12+3*i,3.5f);
#else
        for (int i=0;i<4;++i) {
            const float offset=i==1||i==2?0.f:5.f;
            g.drawLine(2+i*6.f,22-offset,8+i*6.f,offset,4);
        }
#endif
    }
#if DAPRES_KIND == 29
    void wave(Graphics& g,Rect r,Colour colour,float weight) const {
        const auto head=proc.cursor.load();
        Path path;
        for(unsigned i=0;i<256;++i) {
            float v=proc.scope[(head+i)%256].load(std::memory_order_relaxed);
            if(!std::isfinite(v)) v=0;
            float x=r.getX()+i*r.getWidth()/255.f;
            float y=r.getCentreY()-r.getHeight()*.50f*jlimit(-1.f,1.f,v);
            if(i==0) path.startNewSubPath(x,y); else path.lineTo(x,y);
        }
        g.setColour(colour);
        g.strokePath(path,PathStrokeType(weight,PathStrokeType::curved,PathStrokeType::rounded));
    }
#endif
    void drawDisplay(Graphics& g) {
        g.setColour(yellow);
        g.fillRect(field);
        symbol(g);
        const int top=fieldY+8;
        // Studio 30's blue extension lamp. The centre follows the processor
        // (Slack contacts, Frost wet level, or the Inflection envelope).
        const bool moving=lamp>.015f && !bypass.getToggleState();
        g.setColour(blue);
        g.fillEllipse(830.f,fieldY+14.f,18,18);
        if(moving) {
            g.setColour(yellow);
            g.fillEllipse(835.f,fieldY+19.f,8,8);
        }
#if DAPRES_KIND == 29
        text(g,String(curve.count)+(curve.count==1?" EVENT":" EVENTS"),{79,top,140,30},16,ink,
             Justification::centredLeft,true,.05f);
        const int focus=held>=0?held:hovered;
        const String hint=focus<0 ? String("Drag a point to change its time and height") :
            ("Point "+String(focus+1)+"      Time "+String(curve.t[focus]*100,1)+"%      Height "+
             String(curve.h[focus]*100,1)+"%");
        text(g,hint,{206,top,407,30},15,ink,Justification::centredLeft,false);
        wave(g,{624,top+1,188,27},ink,1.5f);
#else
        text(g,"OUTPUT",{79,top,112,30},16,ink,Justification::centredLeft,true,.05f);
#if DAPRES_KIND == 4
        if(dxVoice.isVisible())
            text(g,"DX7 VOICE  /  DENSITY",{184,top,200,30},14,ink,Justification::centredRight,true,.04f);
#endif
        float peak=0;
        for(const auto& sample:proc.scope) {
            const float value=sample.load(std::memory_order_relaxed);
            if(std::isfinite(value)) peak=jmax(peak,std::abs(value));
        }
        const String value=peak>1.e-5f ? String(Decibels::gainToDecibels(peak),1)+" dB" : String::fromUTF8("−∞ dB");
        text(g,value,{664,top,156,30},17,ink,Justification::centredRight);
#endif
        if(bypass.getToggleState()){
            const auto strip=field.withHeight(printTop);
            g.setColour(yellow.withAlpha(.75f));g.fillRect(strip);
            text(g,"BYPASS",strip,18,ink,Justification::centred,true,.1f);
        }
    }
#if DAPRES_KIND == 29
    dapres::Curve curve;
    std::array<RangedAudioParameter*,8> hp{},tp{};
    int held=-1,hovered=-1;
    static double actual(RangedAudioParameter* p) {
        return p->convertFrom0to1(p->getValue());
    }
    static void write(RangedAudioParameter* p,double v) {
        p->setValueNotifyingHost(p->convertTo0to1(float(v)));
    }
    static void edit(RangedAudioParameter* p,double v) {
        p->beginChangeGesture(); write(p,v); p->endChangeGesture();
    }
    void loadScore(int index) {
        dapres::Curve c;c.preset(index);
        for(int i=0;i<8;++i) {
            edit(hp[i],c.h[i]); edit(tp[i],c.t[i]);
        }
        edit(state.getParameter("art"),c.art);
        edit(state.getParameter("tempo"),c.bpm);
        edit(state.getParameter("root"),c.root);
        edit(state.getParameter("span"),c.span);
        refreshCurve();repaint(field);
    }
    void refreshCurve() {
        dapres::Curve::Row h{},t{};
        for(int i=0;i<8;++i){ h[i]=actual(hp[i]); t[i]=actual(tp[i]); }
        curve.set(h,t,actual(state.getParameter("art")),actual(state.getParameter("tempo")),
                  roundToInt(actual(state.getParameter("root"))),roundToInt(actual(state.getParameter("span"))));
        int match=0;
        for(int slot=0;slot<4;++slot) {
            dapres::Curve c;c.preset(slot);
            if (c.root!=curve.root||c.span!=curve.span||std::abs(c.bpm-curve.bpm)>.001||
                std::abs(c.art-curve.art)>.00001) continue;
            bool ok=true;
            for(int i=0;i<8;++i)
                if(std::abs(c.h[i]-curve.h[i])>.00001||std::abs(c.t[i]-curve.t[i])>.00001) ok=false;
            if(ok) { match=slot+1;break; }
        }
        if(menu.getSelectedId()!=match) menu.setSelectedId(match,dontSendNotification);
    }
    // Shared transform for Imprint's eight handles and their drag gestures.
    static constexpr double knotLeft=pad+printWidth*.023, knotWidth=printWidth*.954;
    static constexpr double knotBase=fieldY+printTop+printHeight*.888, knotHeight=printHeight*.77;
    Point<float> point(int i) const {
        return {float(knotLeft+knotWidth*curve.t[i]),float(knotBase-knotHeight*curve.h[i])};
    }
    int hit(const MouseEvent& e) const {
        if (bypass.getToggleState()) return -1;
        for(int i=0;i<8;++i) if (point(i).getDistanceFrom(e.position)<=16.f) return i;
        return -1;
    }
    void mouseMove(const MouseEvent& e) override {
        hovered=hit(e);
        setMouseCursor(hovered>=0?MouseCursor::DraggingHandCursor:MouseCursor::NormalCursor);
    }
    void mouseExit(const MouseEvent&) override { hovered=-1; }
    void mouseDown(const MouseEvent& e) override {
        releasePoint();
        held=hit(e);
        if(held<0)return;
        hp[held]->beginChangeGesture();tp[held]->beginChangeGesture();
    }
    void mouseDrag(const MouseEvent& e) override {
        if(held<0)return;
        const double lo=held?curve.t[held-1]+.047:.024;
        const double hi=held<7?curve.t[held+1]-.047:.976;
        const double t=lo<hi?jlimit(lo,hi,(e.position.x-knotLeft)/knotWidth):curve.t[held];
        write(tp[held],t);
        write(hp[held],jlimit(0.,1.,(knotBase-e.position.y)/knotHeight));
        refreshCurve();
        repaint(field);
    }
    void releasePoint() {
        if(held<0)return;
        tp[held]->endChangeGesture();hp[held]->endChangeGesture();held=-1;
    }
    void mouseUp(const MouseEvent& e) override { releasePoint();mouseMove(e); }
#endif
};

class NativeEditor final : public AudioProcessorEditor {
public:
    explicit NativeEditor(DapresProcessor& p):AudioProcessorEditor(p),panel(p) {
        addAndMakeVisible(panel);
        setResizable(true,true);
        setResizeLimits(widthPx*3/4,heightPx*3/4,widthPx*2,heightPx*2);
        if(auto* limits=getConstrainer()) limits->setFixedAspectRatio(double(widthPx)/heightPx);
        setSize(widthPx,heightPx);
    }
    void paint(Graphics& g) override { g.fillAll(silver); }
    void resized() override {
        const float zoom=jmin(getWidth()/float(widthPx),getHeight()/float(heightPx));
        if(zoom>0) panel.setTransform(AffineTransform::scale(zoom).translated(
            (getWidth()-widthPx*zoom)*.5f,(getHeight()-heightPx*zoom)*.5f));
    }
private:
    Panel panel;
};
} // namespace

juce::AudioProcessorEditor* DapresProcessor::createEditor() { return new NativeEditor(*this); }
