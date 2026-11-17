from modulefinder import test
import sys
import os
import numpy as np
import pandas as pd
from scipy.sparse import csr_matrix
# Bir üst klasörü (ana_proje_klasoru) Python arama yoluna ekler
ana_dizin = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
sys.path.append(ana_dizin)

# Artık ml klasörünü sorunsuz içe aktarabilirsiniz
from ml.data import load_positive_interactions, prepare
from ml.run_models import quick_hit_rate, check_no_seen, load_titles, show_examples
import ml.models
from ml.models import ItemKNN, PopularityModel, recommend

K = 10  # her kullanıcı için kaç öneri döndürülecek

p = prepare()
train, test = p.train, p.test

'''popularity model ve item-based KNN modelini kullanarak öneriler oluşturur ve hit rate hesaplar.
item-based KNN modelinde n_neighbors parametresi 20, 50 ve 100 olarak denenir.
Sonuçlar, her model için hit rate@10 değerini içeren bir tablo olarak yazdırılır.
'''
models = [PopularityModel()] + [ItemKNN(n) for n in (20, 50, 100)]
recs, rows = {}, [] # recs: öneriler, rows: sonuçlar
def run_models():
    
    for model in models:
        model.fit(train)

        top_items, _ = recommend(model, train, K)

        check_no_seen(top_items, train)
        recs[model.name] = top_items
        rows.append({
            "model": model.name,
            "hit_rate@10": round(quick_hit_rate(top_items, test), 4),
        })
    top_items , _ = recommend(model, train, K)
    print(pd.DataFrame(rows).to_string(index=False))
    
    recs[model.name] = top_items            
    
'''quick_hit_rate fonksiyonu, test setindeki kullanıcıların 
beğendiği filmlerden kaç tanesinin önerilen filmler arasında olduğunu
hesaplar.'''
def run_quick_hit_rate():
    hits, users = 0, 0 # hits: test'de beğenilen ve önerilen film sayısı, users: test'de beğenilen kullanıcı sayısı
    for u in range(test.shape[0]):
        test_items = test.indices[test.indptr[u]:test.indptr[u + 1]]
        if len(test_items) == 0:
            print(f"Kullanıcı {u} için test beğenisi yok.")
            continue
        users += 1
        if np.isin(top_items[u], test_items).any():
            hits += 1
    print("Hit rate:", hits / users) 
    # Sonuç 0.88 ise demek ki test'de beğenilen kullanıcıların %88'i için önerilen filmlerden en az biri test'de beğenilmiş.
    # Sonuç 0.4359 ise demek ki test'de beğenilen kullanıcıların %43.59'u için önerilen filmlerden en az biri test'de beğenilmiş.

    '''Sonuçlar hakkında:
    K = 10 için hit rate: 0.4359 bu da demek ki test'de beğenilen kullanıcıların %43.59'u için önerilen filmlerden en az biri test'de beğenilmiş.
    K = 20 için hit rate: 0.58 bu da demek ki test'de beğenilen kullanıcıların %58'i için önerilen filmlerden en az biri test'de beğenilmiş.
    K = 50 için hit rate: 0.78 bu da demek ki test'de beğenilen kullanıcıların %78'i için önerilen filmlerden en az biri test'de beğenilmiş.
    K = 100 için hit rate: 0.88 bu da demek ki test'de beğenilen kullanıcıların %88'i için önerilen filmlerden en az biri test'de beğenilmiş.
    '''

def run_check_no_seen():
    train = csr_matrix([ 
        [1, 0, 1, 0, 0],
        [0, 1, 0, 1, 0]
    ])

    top_items = np.array([
            [0, 3],
            [0, 2]
        ])
    try:
        check_no_seen(top_items, train)
        print("Kontrol başarılı!")

    except AssertionError as e:
        print("Kontrol başarısız:", e)

def show_examples(name, user_idxs, train, top_items, user_ids, item_ids):
    rng = np.random.default_rng(42)
    for u in user_idxs:
        liked = train.indices[train.indptr[u]:train.indptr[u + 1]]
        sample = rng.choice(liked, size=min(8, len(liked)), replace=False)
        rec = top_items[u]
        titles = load_titles(np.concatenate([item_ids[sample], item_ids[rec]]))
        print(f"\n--- [{name}] kullanıcı {user_ids[u]} (train'de {len(liked)} beğeni) ---")
        print("Beğendiklerinden örnekler:")
        for m in item_ids[sample]:
            print("   ", titles[m])
        print("Önerilen ilk 10:")
        for m in item_ids[rec]:
            print("   ", titles[m])
            
def run_show_examples():
    
    for model in models:
        model.fit(train)

        top_items, _ = recommend(model, train, K)

        check_no_seen(top_items, train)
        recs[model.name] = top_items
        rows.append({
            "model": model.name,
            "hit_rate@10": round(quick_hit_rate(top_items, test), 4),
        })
    top_items , _ = recommend(model, train, K)
    #print(pd.DataFrame(rows).to_string(index=False))
    
    recs[model.name] = top_items            
    show_examples("item_knn_50", [0, 1, 2], train, recs["item_knn_50"], p.user_ids, p.item_ids)
    
run_show_examples()