# 마이페이지 아이콘 글꼴

마이페이지, 포인트 내역, 설정에서 사용하는 세 아이콘의 글리프만 남겼습니다.
원본의 코드 포인트, 윤곽과 글자 폭은 유지하고 글꼴 이름을 바꾸었습니다.
원본은 `@expo/vector-icons@15.1.1`의 MaterialCommunityIcons.ttf이며
[`@mdi/font@7.4.47`](https://www.npmjs.com/package/@mdi/font/v/7.4.47)의
materialdesignicons-webfont.ttf와 SHA-256이 같습니다.

[Pictogrammers 배포 고지](LICENSE)와 [Apache 2.0 전문](Apache-2.0.txt)을
이 디렉터리와 글꼴의 라이선스 항목에 포함했습니다.

## 다시 만들기

앱 빌드에는 저장된 글꼴을 사용합니다. 아이콘 구성을 바꿀 때만 아래 코드를
프로젝트 루트에서 Python과 fonttools 4.61.1로 실행합니다.
`src/components/mypage/AccountIcon.js`의 이름과 코드 포인트도 함께 갱신합니다.

```python
from hashlib import sha256
from pathlib import Path
from fontTools import subset
from fontTools.ttLib import TTFont

src = Path("node_modules/@expo/vector-icons/build/vendor/react-native-vector-icons/Fonts/MaterialCommunityIcons.ttf")
assert sha256(src.read_bytes()).hexdigest() == "61e8aba5a4e981fe22cf7c8e8bcdbea00476e75c62c37f01bf7ee33361d68428"
folder = Path("assets/fonts/material-community")
font = TTFont(src, recalcBBoxes=False, recalcTimestamp=False)
options = subset.Options()
options.glyph_names = True
options.name_IDs = ["*"]
subset_font = subset.Subsetter(options)
subset_font.populate(unicodes=[0xF05CA, 0xF1C53, 0xF1C54])
subset_font.subset(font)

family = "haazy-material-community"
def name(index, value):
    font["name"].setName(value, index, 3, 1, 0x409)

for index in [1, 3, 4, 6]:
    name(index, family)
name(10, "Modified three-glyph subset of Pictogrammers Material Design Icons 7.4.47 for Haazy.")
name(13, "\n".join((folder / file).read_text(encoding="utf-8") for file in ["LICENSE", "Apache-2.0.txt"]))
name(14, "https://www.apache.org/licenses/LICENSE-2.0")
font.save(folder / (family + ".ttf"))
```
