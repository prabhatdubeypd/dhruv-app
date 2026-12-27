#!/bin/sh
# Builds Dhruv for Android with only the Android tools, no Gradle. Use: sh build.sh        for the phone (arm64)
#                                                                    sh build.sh debug  for the emulator (x86_64)
set -e; cd "$(dirname "$0")"; SDK="$LOCALAPPDATA/Android/Sdk"; BT="$SDK/build-tools/35.0.1"; JAR="$SDK/platforms/android-36/android.jar"; export JAVA_HOME="C:/Program Files/Android/Android Studio/jbr"; J="$JAVA_HOME/bin"
ABI=arm64-v8a; DBG=""; NAME=Dhruv-phone; [ "$1" = debug ] && ABI=x86_64 && DBG="--debug-mode" && NAME=debug
P=../data/phone-parts; M=../models; K="$M/sherpa-onnx-kws-zipformer-zh-en-3M-2025-12-20"; E=epoch-13-avg-2-chunk-8-left-64; W=../data/phone-build; HERE=$(basename "$PWD"); KEEP=speaker.onnx; [ "$HERE" = phone-public ] && NAME=Dhruv && KEEP=silero_vad.onnx && W=../data/phone-build-public
KEY=../data/dhruv-release.jks; PASS=$(cat ../data/dhruv-release.txt) # Every update must be signed with this same key, or phones refuse it.
rm -rf $W/out; mkdir -p $W/out/classes $W/out/gen $W/root/assets/kws $W/root/assets/tts $W/lib
[ -f $W/lib/jni/$ABI/libsherpa-onnx-jni.so ] || unzip -qo $P/aar/sherpa.aar classes.jar jni/$ABI/libsherpa-onnx-jni.so -d $W/lib
cp $K/encoder-$E.int8.onnx $W/root/assets/kws/encoder.onnx; cp $K/decoder-$E.onnx $W/root/assets/kws/decoder.onnx; cp $K/joiner-$E.int8.onnx $W/root/assets/kws/joiner.onnx; cp $K/tokens.txt $K/en.phone keywords.txt $W/root/assets/kws/
cp $M/silero_vad.onnx $W/root/assets/; [ $KEEP = speaker.onnx ] && cp $P/voice/speaker.onnx $W/root/assets/; cp $M/sherpa-onnx-supertonic-3-tts-int8-2026-05-11/*.onnx $M/sherpa-onnx-supertonic-3-tts-int8-2026-05-11/*.bin $M/sherpa-onnx-supertonic-3-tts-int8-2026-05-11/tts.json $W/root/assets/tts/
(cd .. && npx vite build --config $HERE/vite.config.js --logLevel warn)
rm -rf $W/root/lib; mkdir -p $W/root/lib/$ABI; cp $W/lib/jni/$ABI/*.so $W/root/lib/$ABI/
"$BT/aapt2" compile --dir res -o $W/out/res.zip; "$BT/aapt2" link $DBG -0 onnx -0 bin -0 so -o $W/out/a.apk -I "$JAR" --manifest AndroidManifest.xml --java $W/out/gen $W/out/res.zip
"$J/javac" -nowarn -Xlint:-options -Xlint:-deprecation -source 11 -target 11 -classpath "$JAR;$W/lib/classes.jar" -d $W/out/classes src/com/dhruv/phone/*.java $W/out/gen/com/dhruv/phone/R.java
KT="C:/Program Files/Android/Android Studio/plugins/Kotlin/kotlinc/lib/kotlin-stdlib.jar"
"$J/java" -cp "$BT/lib/d8.jar" com.android.tools.r8.D8 --min-api 30 --lib "$JAR" --output $W/out $W/lib/classes.jar "$KT" $(find $W/out/classes -name '*.class') 2>&1 | grep -v "^Warning\|^  " || true
(cd $W/out && "$J/jar" uf a.apk classes*.dex && cd ../root && "$J/jar" uf0 ../out/a.apk lib assets); "$BT/zipalign" -f -p 4 $W/out/a.apk $W/out/b.apk
"$J/java" -jar "$BT/lib/apksigner.jar" sign --ks $KEY --ks-pass "pass:$PASS" --out $NAME.apk $W/out/b.apk; rm -rf $W/out *.idsig
for f in assets/tts/tts.json assets/kws/tokens.txt assets/web/index.html assets/$KEEP lib/$ABI/libsherpa-onnx-jni.so classes.dex; do unzip -l $NAME.apk | grep -q " $f$" || { echo "MISSING $f"; exit 1; }; done; ls -la $NAME.apk
